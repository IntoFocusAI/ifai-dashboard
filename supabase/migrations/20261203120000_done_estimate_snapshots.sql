-- APPLIED to production 3 Dec 2026 by PM35 (Claude), Brian Magazu's go (decision 202), with Toolbelt
-- apply_migration: version 20261203200837, name done_estimate_snapshots. Applied without the begin/commit
-- lines (apply_migration runs in its own transaction). Post-apply check returned f, t, f, t, t as expected.
-- Not applied to the SANDBOX, MIRROR or CLAUDE copies: SANDBOX lacks private.can_read_set_aside_client
-- (1.6 lockdown), and the CLAUDE copy is not enabled on the Toolbelt assistant. Worker 35.3 wrote it.
--
-- What it adds: the dollar estimate a to-do carried at the moment someone marked it Done.
-- Done records (public.issue_set_asides, FDD N-08) store who, when and a note, but the dashboard
-- recalculates estimates live, so the figure at completion was lost. This keeps it, as groundwork
-- for S-03 Progress, ST-09 (won-back ledger) and ST-10 (fix results). No screen reads it yet.
--
-- ADDITIVE ONLY. It creates three objects and changes nothing that exists:
--   1. table public.done_estimate_snapshots: one row per Done, keyed to the Done record
--      (set_aside_id, plus client_key, check_key, entity_key and done_at = the record's set_at
--      at that Done). Amounts are a month, as the item showed them (monthly_low / mid / high),
--      with the estimate line, the trail's inputs (jsonb), the benchmark register version and
--      captured_at. An item with no approved estimate gets a row with null amounts and a
--      reason_code ('no_estimate', or 'not_available' when its figure read Not available*), so
--      the gap is explicit.
--      Append, never overwrite: a reopen and a second Done gives the record a new set_at, so a
--      new row. The newest row whose done_at equals the record's set_at, while the record is an
--      active Done, is the current one. A repeat call for the same Done keeps the first row.
--   2. policy client_read on that table, the same rule as public.issue_set_asides (1.6 lockdown,
--      20261123130100): a signed-in member reads only their own client's rows; staff read every
--      client. anon reads nothing. No write policy: writes go only through the function below.
--   3. function public.save_done_estimate_snapshot(...), SECURITY DEFINER in the style of
--      public.mark_issue_done: the same input checks (private.check_issue_input: known client,
--      the caller's membership of that client, known check, item id that fits the check), then it
--      finds the open Done record and appends the snapshot. Only within 15 minutes of the Done,
--      so the figure is the one at that moment (a later estimate is a backfill, which Brian has
--      not decided; see the pull request).
--
-- Grants: the table loses the Supabase default grants (anon, authenticated, PUBLIC) and gets
-- SELECT for authenticated only; service_role keeps its default. public.issue_set_asides keeps the
-- Supabase defaults for authenticated but has no write policy, so the effect is the same: signed-in
-- users read their client's rows and cannot write directly. The function is executable by
-- authenticated and service_role only (as 20261118190000 left mark_issue_done).
--
-- Check after applying (expect: f, t, f, t, t):
--   select has_table_privilege('anon', 'public.done_estimate_snapshots', 'select'),
--          has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'select'),
--          has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'insert'),
--          has_function_privilege('authenticated',
--            'public.save_done_estimate_snapshot(text,text,text,numeric,numeric,numeric,text,text,jsonb,text,boolean)', 'execute'),
--          (select relrowsecurity from pg_class where oid = 'public.done_estimate_snapshots'::regclass);
--   and: bash supabase/tests/run.sh (done_estimate_snapshots.test.sql).
--
-- Undo (nothing else depends on these; the app treats a failed snapshot save as a logged warning
-- and Done still works):
--   drop function if exists public.save_done_estimate_snapshot(text, text, text, numeric, numeric, numeric, text, text, jsonb, text, boolean);
--   drop table if exists public.done_estimate_snapshots;
--   notify pgrst, 'reload schema';

begin;

-- 1. Table --------------------------------------------------------------------------------------

create table public.done_estimate_snapshots (
  id uuid primary key default gen_random_uuid(),
  -- The Done record. Its row is reused across reopen and Done again; done_at tells the Dones apart.
  set_aside_id uuid not null references public.issue_set_asides(id),
  client_key text not null references public.set_aside_clients(client_key),
  check_key text not null references public.set_aside_checks(check_key),
  entity_key text not null check (char_length(entity_key) between 1 and 500),
  -- public.issue_set_asides.set_at at this Done.
  done_at timestamptz not null,
  -- The estimate as the item showed it, a month, USD. Null when reason_code says why there is none.
  monthly_low numeric(14, 2),
  monthly_mid numeric(14, 2),
  monthly_high numeric(14, 2),
  -- True when the item showed a range only, never a single figure (the AI slices).
  range_only boolean not null default false,
  -- The estimate line (lib/estimates/types.ts EstimateLineId, for example buy_box, ai_unbranded).
  estimate_line text check (estimate_line is null or estimate_line ~ '^[a-z0-9_]{2,60}$'),
  -- no_estimate: the item showed no approved estimate. not_available: its figure read Not available*.
  reason_code text check (reason_code is null or reason_code in ('no_estimate', 'not_available')),
  -- What the trail ("Calculation") showed: formula, inputs, benchmarks used, coverage, confidence.
  trail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(trail) = 'object' and octet_length(trail::text) <= 65536),
  -- The benchmark register version the figure was computed with (lib/set-aside/done-estimate.ts).
  benchmark_version text check (benchmark_version is null or benchmark_version ~ '^[a-z0-9_.:-]{1,60}$'),
  captured_by_user_id uuid references auth.users(id) on delete set null,
  captured_at timestamptz not null default now(),
  constraint done_estimate_snapshots_amounts check (
    (reason_code is null
      and monthly_low is not null and monthly_mid is not null and monthly_high is not null
      and monthly_low >= 0 and monthly_low <= monthly_mid and monthly_mid <= monthly_high
      and estimate_line is not null)
    or (reason_code is not null
      and monthly_low is null and monthly_mid is null and monthly_high is null)
  ),
  -- One snapshot per Done; a reopen and Done again has a new done_at, so it appends.
  constraint done_estimate_snapshots_one_per_done unique (set_aside_id, done_at)
);

create index done_estimate_snapshots_item_idx
  on public.done_estimate_snapshots (client_key, check_key, entity_key, done_at desc);

comment on table public.done_estimate_snapshots is
  'Worker 35.3: the estimate a to-do carried when it was marked Done (append only; newest for an open Done is current). Groundwork for S-03, ST-09, ST-10.';

-- 2. Access: the same rule as public.issue_set_asides ------------------------------------------

alter table public.done_estimate_snapshots enable row level security;

revoke all on table public.done_estimate_snapshots from anon, authenticated, public;
grant select on table public.done_estimate_snapshots to authenticated;

create policy client_read on public.done_estimate_snapshots
  for select to authenticated
  using (private.can_read_set_aside_client(client_key));

-- 3. Write ---------------------------------------------------------------------------------------

create function public.save_done_estimate_snapshot(
  p_client_key text,
  p_check_key text,
  p_entity_key text,
  p_monthly_low numeric,
  p_monthly_mid numeric,
  p_monthly_high numeric,
  p_estimate_line text,
  p_reason_code text,
  p_trail jsonb default '{}'::jsonb,
  p_benchmark_version text default null,
  p_range_only boolean default false
)
returns public.done_estimate_snapshots
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := btrim(coalesce(p_entity_key, ''));
  v_trail jsonb := coalesce(p_trail, '{}'::jsonb);
  v_done public.issue_set_asides;
  v_row public.done_estimate_snapshots;
begin
  -- The same checks as Done: known client, the caller's membership of it, known check, item id
  -- that fits the check. A snapshot has no name or note of its own, so a fixed name passes.
  perform private.check_issue_input(p_client_key, p_check_key, v_key, 'snapshot', null);

  if p_reason_code is null then
    if p_monthly_low is null or p_monthly_mid is null or p_monthly_high is null
       or p_monthly_low < 0 or p_monthly_low > p_monthly_mid or p_monthly_mid > p_monthly_high then
      raise exception 'An estimate needs a low, mid and high, in that order.' using errcode = '22023';
    end if;
    if p_estimate_line is null then
      raise exception 'An estimate needs its line.' using errcode = '22023';
    end if;
  elsif p_reason_code not in ('no_estimate', 'not_available') then
    raise exception 'Unknown snapshot reason.' using errcode = '22023';
  elsif p_monthly_low is not null or p_monthly_mid is not null or p_monthly_high is not null then
    raise exception 'A snapshot with a reason has no amounts.' using errcode = '22023';
  end if;
  if p_estimate_line is not null and p_estimate_line !~ '^[a-z0-9_]{2,60}$' then
    raise exception 'That estimate line does not fit.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_trail) <> 'object' or octet_length(v_trail::text) > 65536 then
    raise exception 'The trail must be an object under 64 KB.' using errcode = '22023';
  end if;
  if p_benchmark_version is not null and p_benchmark_version !~ '^[a-z0-9_.:-]{1,60}$' then
    raise exception 'That benchmark version does not fit.' using errcode = '22023';
  end if;

  -- The open Done record for this item.
  select * into v_done from public.issue_set_asides
   where client_key = p_client_key and check_key = p_check_key and entity_key = v_key
     and status = 'active' and outcome = 'done';
  if not found then
    raise exception 'That item is not marked Done.' using errcode = '22023';
  end if;
  if v_done.set_at < now() - interval '15 minutes' then
    raise exception 'The estimate is saved only when the item is marked Done.' using errcode = '22023';
  end if;

  insert into public.done_estimate_snapshots
    (set_aside_id, client_key, check_key, entity_key, done_at,
     monthly_low, monthly_mid, monthly_high, range_only, estimate_line, reason_code,
     trail, benchmark_version, captured_by_user_id)
  values
    (v_done.id, p_client_key, p_check_key, v_key, v_done.set_at,
     round(p_monthly_low, 2), round(p_monthly_mid, 2), round(p_monthly_high, 2),
     coalesce(p_range_only, false), p_estimate_line,
     p_reason_code, v_trail, p_benchmark_version, auth.uid())
  on conflict on constraint done_estimate_snapshots_one_per_done do nothing
  returning * into v_row;

  -- A repeat call for the same Done keeps the first snapshot.
  if v_row.id is null then
    select * into v_row from public.done_estimate_snapshots
     where set_aside_id = v_done.id and done_at = v_done.set_at;
  end if;
  return v_row;
end;
$$;

revoke all on function public.save_done_estimate_snapshot(text, text, text, numeric, numeric, numeric, text, text, jsonb, text, boolean) from public, anon;
grant execute on function public.save_done_estimate_snapshot(text, text, text, numeric, numeric, numeric, text, text, jsonb, text, boolean) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
