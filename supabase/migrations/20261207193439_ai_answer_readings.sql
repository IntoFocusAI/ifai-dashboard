-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12 (decisions 203, 208, 210, 213; plan docs/a12-plan.md section 3): what each stored AI
-- shopping answer recommends, read from its text by the Toolbelt step ai_answer_brand_reader
-- (spec docs/answer-brand-reader.md).
--
-- ADDITIVE ONLY. It creates new objects. No existing table, view, function, grant or row is
-- changed or deleted, and no dashboard figure reads these objects yet (figures switch in a later,
-- approved change, once Brian Magazu has seen before-and-after figures).
--
--   1. table command.ai_answer_readings: one row per client and stored answer. The brands the
--      answer names (with whole-word mention counts), the brand it recommends or "no clear pick",
--      the rule that decided (1 to 9), the deciding quote, and provenance (model, reader version,
--      when, credits). status: read, error_text (an engine error saved as an answer, A-13),
--      empty, failed (the model reply failed the checks twice; retried on a later pass).
--      Keyed by the dashboard client_key (command.client_organizations), the same key as the
--      A-08 question store. Written only by the reader, with the service role.
--   2. view command.ai_answer_reader_calls: every stored AI call of every client in one shape,
--      with its question type from command.client_questions. What the reader reads and what the
--      coverage check counts. Backend only. A new client is one more union branch here until the
--      core schema migration gives every client one call table; the reader itself has no client
--      names.
--   3. function public.ai_answer_readings_list(client_key, from, to): the readings of one client
--      in a window, with the question type, for IntoFocus staff and that client's own members.
--   4. function public.ai_answer_reading_coverage(client_key, from, to): answered shopping calls
--      in the window and how many have a finished reading (read, error_text or empty). The
--      dashboard switches a window to the new figures only when the two are equal.
--
-- Why functions and not views for the dashboard: tables in command are treated as one client's
-- schema by the 1.6 isolation tests; like the A-08 question store, a table holding every
-- client's rows is backend only and members read it through a function that checks membership
-- (command.can_read_client_key).
--
-- Access: RLS on the table with a membership read policy and no grant to anon or authenticated.
-- The backend view runs as the caller and is granted to service_role only. Both functions are
-- SECURITY DEFINER, check command.can_read_client_key(p_client_key) and are executable by
-- authenticated and service_role only.
--
-- Check after applying:
--   select count(*) from command.ai_answer_readings;                      -- 0 before the backfill
--   select client_key, call_source, count(*) from command.ai_answer_reader_calls group by 1, 2;
--
-- Undo (in this order; nothing else depends on these):
--   drop function if exists public.ai_answer_reading_coverage(text, timestamptz, timestamptz);
--   drop function if exists public.ai_answer_readings_list(text, timestamptz, timestamptz);
--   drop view if exists command.ai_answer_reader_calls;
--   drop table if exists command.ai_answer_readings;
--   notify pgrst, 'reload schema';
-- The dashboard does not read these yet, so nothing on screen changes on undo.
--
-- Applied: 7 Dec 2026 by Worker A-12 (Claude) for Brian Watson, after the local database tests
-- passed, with Toolbelt apply_migration (Fender workspace Supabase connector), name
-- ai_answer_readings. Production only; not applied to the SANDBOX, MIRROR or CLAUDE copies.
-- Checked after applying: 0 readings; the backend view returns fender api_run 18,270, fender
-- history_run 18,505, ledlenser api_run 6,533, ledlenser history_run 4,371 calls, every shopping
-- call with a question type; a brand pick with no brand and a pick on a failed reading are both
-- refused (the row checks, which the local fixture cannot test because it drops CHECK
-- constraints on the tables it fills).

begin;

create table command.ai_answer_readings (
  client_key text not null references command.client_organizations (client_key),
  call_source text not null check (call_source in ('api_run', 'history_run')),
  call_id text not null,
  audit_run_id uuid,
  prompt_key text,
  engine text,
  called_at timestamptz,
  answer_hash text not null,
  status text not null check (status in ('read', 'error_text', 'empty', 'failed')),
  pick text check (pick in ('brand', 'no_clear_pick')),
  recommended_brand text,
  pick_rule smallint check (pick_rule between 1 and 9),
  pick_quote text check (pick_quote is null or char_length(pick_quote) <= 200),
  brands_named jsonb not null default '[]'::jsonb check (jsonb_typeof(brands_named) = 'array'),
  model text,
  reader_version text not null,
  read_at timestamptz not null default now(),
  attempts smallint not null default 1,
  error_detail text check (error_detail is null or char_length(error_detail) <= 500),
  credits numeric,
  primary key (client_key, call_source, call_id),
  -- A pick only on a finished reading; a brand pick always names its brand, no clear pick never does.
  check ((status = 'read') = (pick is not null)),
  check ((pick = 'brand') = (recommended_brand is not null and recommended_brand <> '')),
  check (status <> 'read' or model is not null)
);
create index ai_answer_readings_run_idx on command.ai_answer_readings (client_key, audit_run_id);
create index ai_answer_readings_called_idx on command.ai_answer_readings (client_key, called_at);
comment on table command.ai_answer_readings is
  'A-12: per stored AI answer, the brands it names and the brand it recommends (rules 1-9, docs/data-foundations-audit.md). Written only by the Toolbelt reader ai_answer_brand_reader (service role).';
comment on column command.ai_answer_readings.brands_named is
  'Every brand the answer names, as written: [{"brand": "...", "mentions": n, "words": ["..."]}]. mentions = whole-word, case-blind matches of words in the answer, counted by code.';
comment on column command.ai_answer_readings.pick_rule is
  'The rule that decided: 1-8 from the model, 9 from code (no pick under 1-8 and one brand named at least twice as often as the next, and at least twice).';
comment on column command.ai_answer_readings.answer_hash is
  'SHA-256 of the answer text read. A call whose text changes is read again.';

alter table command.ai_answer_readings enable row level security;
create policy client_read on command.ai_answer_readings
  for select to authenticated using (command.can_read_client_key(client_key));
revoke all on command.ai_answer_readings from public, anon, authenticated;
grant all on command.ai_answer_readings to service_role;

-- Every client's stored calls in one shape (backend only).
create view command.ai_answer_reader_calls with (security_invoker = true) as
with calls as (
  select 'fender'::text as client_key, 'history_run'::text as call_source, c.id::text as call_id, c.audit_run_id,
         c.prompt_key, c.prompt_text, c.prompt_kind, c.engine::text as engine, c.call_status, c.outcome,
         c.primary_brand, c.answer_text, c.created_at as called_at, c.run_state, c.published_at
  from canvas_private.ai_history_calls c
  union all
  select 'fender', 'api_run', c.id::text, c.audit_run_id, c.prompt_key, c.prompt_text, c.prompt_kind, c.engine::text,
         c.call_status, c.outcome, c.primary_brand, c.answer_text, c.created_at, c.run_state, c.published_at
  from canvas_private.ai_api_calls c
  union all
  select 'ledlenser', 'history_run', c.id::text, c.audit_run_id, c.prompt_key, c.prompt_text, c.prompt_kind, c.engine::text,
         c.call_status, c.outcome, c.primary_brand, c.answer_text, c.created_at, c.run_state, c.published_at
  from ledlenser_private.ai_history_calls c
  union all
  select 'ledlenser', 'api_run', c.id::text, c.audit_run_id, c.prompt_key, c.prompt_text, c.prompt_kind, c.engine::text,
         c.call_status, c.outcome, c.primary_brand, c.answer_text, c.created_at, c.run_state, c.published_at
  from ledlenser_private.ai_api_calls c
)
select k.*, q.question_type
from calls k
left join command.client_questions q on q.client_key = k.client_key and q.prompt_key = k.prompt_key;
comment on view command.ai_answer_reader_calls is
  'A-12: every client''s stored AI calls in one shape, with the question type from the A-08 store. Read by the answer brand reader and the coverage check. Backend only.';
revoke all on command.ai_answer_reader_calls from public, anon, authenticated;
grant select on command.ai_answer_reader_calls to service_role;

-- Reads for the dashboard ---------------------------------------------------------------------

create function public.ai_answer_readings_list(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (call_source text, call_id text, audit_run_id uuid, prompt_key text, question_type text,
               engine text, called_at timestamptz, status text, pick text, recommended_brand text,
               pick_rule smallint, pick_quote text, brands_named jsonb, model text, reader_version text,
               read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.call_source, r.call_id, r.audit_run_id, r.prompt_key, q.question_type, r.engine, r.called_at,
         r.status, r.pick, r.recommended_brand, r.pick_rule, r.pick_quote, r.brands_named, r.model,
         r.reader_version, r.read_at
  from command.ai_answer_readings r
  left join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
  where r.client_key = p_client_key and command.can_read_client_key(p_client_key)
    and r.called_at >= p_from and r.called_at < p_to
  order by r.called_at, r.call_id
$$;
comment on function public.ai_answer_readings_list(text, timestamptz, timestamptz) is
  'A-12: one client''s answer readings in a window, with the question type. IntoFocus staff and the client''s own members only.';

create function public.ai_answer_reading_coverage(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (answered_shopping bigint, covered bigint)
language sql stable security definer set search_path = '' as $$
  select count(*) as answered_shopping,
         count(r.call_id) filter (where r.status in ('read', 'error_text', 'empty')) as covered
  from command.ai_answer_reader_calls c
  left join command.ai_answer_readings r
    on r.client_key = c.client_key and r.call_source = c.call_source and r.call_id = c.call_id
  where c.client_key = p_client_key and command.can_read_client_key(p_client_key)
    and c.call_status = 'answered' and c.prompt_kind is distinct from 'probe'
    and c.called_at >= p_from and c.called_at < p_to
$$;
comment on function public.ai_answer_reading_coverage(text, timestamptz, timestamptz) is
  'A-12 coverage gate: answered shopping calls in the window and how many have a finished reading. Figures switch for a window only when they are equal.';

revoke all on function public.ai_answer_readings_list(text, timestamptz, timestamptz) from public, anon;
revoke all on function public.ai_answer_reading_coverage(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_answer_readings_list(text, timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.ai_answer_reading_coverage(text, timestamptz, timestamptz) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
