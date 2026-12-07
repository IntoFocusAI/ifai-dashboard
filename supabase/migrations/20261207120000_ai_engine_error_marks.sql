-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-13: an AI engine error is never stored or counted as an answer.
-- The data foundations audit (docs/data-foundations-audit.md, PR 348) found engine error text saved
-- as answers: "**Delegation processing failed:** Maximum concurrent chats (10) reached…", "…You have
-- no credits remaining…", Gemini's "I encountered an error doing what you asked…", and empty replies.
-- They were stored with call_status 'answered' and counted as "no clear leader".
--
-- ADDITIVE ONLY. It creates new objects and changes no existing row, table, view or permission:
--   1. table command.ai_engine_error_patterns: the one shared list of error patterns. The collectors
--      (docs/toolbelt-wrenches/ai-engine-error-guard.js), the daily check and this database read it;
--      lib/ai-search/engine-errors.ts mirrors it for the dashboard, and a test keeps the two equal.
--      match_regex is case-insensitive and '.' also matches a newline (Postgres ~* default; JS flags "is").
--   2. table command.ai_engine_error_sources: one row per client's AI answer table. A new client is a
--      new row here (plus the view in its schema below), never a code branch.
--   3. table command.ai_engine_error_marks: one row per stored answer that is really an engine error,
--      keyed by client and the answer row's id. The answer rows themselves are not changed.
--   4. function command.ai_engine_error_key(text): the first active pattern a text matches, else null.
--   5. function command.ai_engine_error_scan(since, mark, marked_by): every stored 'answered' row in
--      every source table whose text matches a pattern; with mark = true it records new ones in the
--      marks table. Returns whether each was already marked, so the daily check can alert on new ones.
--   6. function command.ai_engine_error_prune(apply): marks whose answer row no longer matches (row
--      re-asked and now holds a real answer, now stored as an error, or deleted); apply = true deletes
--      those marks (rows of this migration's own table only).
--   7. views public.canvas_ai_error_calls (Fender) and ledlenser.canvas_ai_error_calls: the marked
--      calls of that client's schema, read by the dashboard to leave them out of every count.
--   8. the backfill: command.ai_engine_error_scan(null, true, …) marks every matching row found today.
--
-- Access: tables keep RLS on. Patterns and sources are readable by signed-in users (no client data).
-- Marks follow the client rule of the answer tables: command.can_read_client_key(client_key). The
-- public view drops the Supabase default grants for anon (20261203120000 does the same). The
-- functions are not executable by anon or authenticated; the collectors and the daily check run as
-- the database owner through the Supabase connector.
--
-- Undo (in this order):
--   drop view if exists ledlenser.canvas_ai_error_calls;
--   drop view if exists public.canvas_ai_error_calls;
--   drop function if exists command.ai_engine_error_prune(boolean);
--   drop function if exists command.ai_engine_error_scan(timestamptz, boolean, text);
--   drop function if exists command.ai_engine_error_key(text);
--   drop table if exists command.ai_engine_error_marks;
--   drop table if exists command.ai_engine_error_sources;
--   drop table if exists command.ai_engine_error_patterns;
--
-- Check after applying (expect t, f, t and the marked counts in the pull request):
--   select has_table_privilege('authenticated', 'public.canvas_ai_error_calls', 'select'),
--          has_table_privilege('anon', 'public.canvas_ai_error_calls', 'select'),
--          has_function_privilege('authenticated', 'command.ai_engine_error_scan(timestamptz,boolean,text)', 'execute') is false;
--   select client_key, pattern_key, count(*) from command.ai_engine_error_marks group by 1, 2 order by 1, 2;
--
-- Applied: 7 Dec 2026 by Worker A-13 (Claude) for Brian Watson, with Toolbelt apply_migration
-- (Fender workspace Supabase connector), name ai_engine_error_marks. Production only; not applied to
-- the SANDBOX, MIRROR or CLAUDE copies.

create table command.ai_engine_error_patterns (
  pattern_key text primary key,
  label text not null,
  match_regex text not null,
  priority integer not null,
  active boolean not null default true,
  example text,
  added_on date not null default current_date
);

comment on table command.ai_engine_error_patterns is
  'FDD A-13: the one list of AI engine error texts. A stored answer matching an active pattern is an error call, not an answer. Mirrored in lib/ai-search/engine-errors.ts (a test keeps them equal).';

insert into command.ai_engine_error_patterns (pattern_key, label, match_regex, priority, example, added_on) values
  ('api_concurrent_chats', 'Engine busy: too many chats open at once',
   '^\s*\**\s*Delegation processing failed:?\**\s*Maximum concurrent chats', 10,
   '**Delegation processing failed:** Maximum concurrent chats (10) reached. Please wait for an active chat to finish.', '2026-12-07'),
  ('api_no_credits', 'Engine account out of credits',
   '^\s*\**\s*Delegation processing failed:?\**\s*You have no credits remaining', 20,
   '**Delegation processing failed:** You have no credits remaining. Add credits to continue using the API at …', '2026-12-07'),
  ('api_delegation_failed', 'Engine call failed',
   '^\s*\**\s*Delegation processing failed', 30,
   '**Delegation processing failed:** 503 credential validation failed …', '2026-12-07'),
  ('chat_ui_error', 'Chat app error message',
   '^\s*(I encountered an error doing what you asked|I seem to be encountering an error|Sorry, something went wrong|I[''’]m having a hard time fulfilling your request).{0,80}$', 40,
   'I encountered an error doing what you asked. Could you try again?', '2026-12-07'),
  ('empty_answer', 'Empty answer',
   '^\s*$', 50,
   '', '2026-12-07');

alter table command.ai_engine_error_patterns enable row level security;
create policy read_patterns on command.ai_engine_error_patterns for select to authenticated using (true);
revoke all on command.ai_engine_error_patterns from public, anon, authenticated;
grant select on command.ai_engine_error_patterns to authenticated;

create table command.ai_engine_error_sources (
  client_key text primary key,
  simulations_table regclass not null,
  added_on date not null default current_date
);

comment on table command.ai_engine_error_sources is
  'FDD A-13: each client''s AI answer table, scanned for engine error text. Add a row for a new client.';

insert into command.ai_engine_error_sources (client_key, simulations_table, added_on) values
  ('fender', 'command.fmic_ai_simulations', '2026-12-07'),
  ('ledlenser', 'ledlenser.ai_simulations', '2026-12-07');

alter table command.ai_engine_error_sources enable row level security;
create policy read_sources on command.ai_engine_error_sources for select to authenticated using (true);
revoke all on command.ai_engine_error_sources from public, anon, authenticated;
grant select on command.ai_engine_error_sources to authenticated;

create table command.ai_engine_error_marks (
  client_key text not null,
  simulation_id uuid not null,
  audit_run_id uuid,
  sim_id integer,
  engine text,
  stored_at timestamptz,
  pattern_key text not null references command.ai_engine_error_patterns (pattern_key),
  marked_at timestamptz not null default now(),
  marked_by text not null,
  primary key (client_key, simulation_id)
);

create index ai_engine_error_marks_run_idx on command.ai_engine_error_marks (client_key, audit_run_id);

comment on table command.ai_engine_error_marks is
  'FDD A-13: stored answers that are engine errors. Every dashboard count leaves these calls out. The answer rows are not changed.';

alter table command.ai_engine_error_marks enable row level security;
create policy client_read on command.ai_engine_error_marks for select to authenticated
  using ((select command.can_read_client_key(client_key)));
revoke all on command.ai_engine_error_marks from public, anon, authenticated;
grant select on command.ai_engine_error_marks to authenticated;

create function command.ai_engine_error_key(answer text)
returns text
language sql
stable
set search_path = ''
as $$
  select p.pattern_key
  from command.ai_engine_error_patterns p
  where p.active and coalesce(answer, '') ~* p.match_regex
  order by p.priority, p.pattern_key
  limit 1
$$;

create function command.ai_engine_error_scan(
  p_since timestamptz default null,
  p_mark boolean default false,
  p_marked_by text default null
)
returns table (
  client_key text,
  simulation_id uuid,
  audit_run_id uuid,
  sim_id integer,
  engine text,
  stored_at timestamptz,
  pattern_key text,
  already_marked boolean
)
language plpgsql
set search_path = ''
as $$
declare
  src record;
begin
  if p_mark and coalesce(btrim(p_marked_by), '') = '' then
    raise exception 'p_marked_by is required when p_mark is true';
  end if;
  for src in select s.client_key, s.simulations_table from command.ai_engine_error_sources s order by s.client_key loop
    return query execute format(
      $q$
      with hits as (
        select s.id, s.audit_run_id, s.sim_id, s.engine::text as engine, s.created_at,
               command.ai_engine_error_key(s.answer_text) as k
        from %s s
        where s.call_status = 'answered' and ($1 is null or s.created_at >= $1)
      )
      select %L::text, h.id, h.audit_run_id, h.sim_id, h.engine, h.created_at, h.k,
             exists (select 1 from command.ai_engine_error_marks m where m.client_key = %L and m.simulation_id = h.id)
      from hits h
      where h.k is not null
      $q$,
      src.simulations_table, src.client_key, src.client_key
    ) using p_since;
    if p_mark then
      execute format(
        $q$
        insert into command.ai_engine_error_marks (client_key, simulation_id, audit_run_id, sim_id, engine, stored_at, pattern_key, marked_by)
        select %L, s.id, s.audit_run_id, s.sim_id, s.engine::text, s.created_at, command.ai_engine_error_key(s.answer_text), $2
        from %s s
        where s.call_status = 'answered' and ($1 is null or s.created_at >= $1)
          and command.ai_engine_error_key(s.answer_text) is not null
        on conflict on constraint ai_engine_error_marks_pkey do nothing
        $q$,
        src.client_key, src.simulations_table
      ) using p_since, p_marked_by;
    end if;
  end loop;
end
$$;

create function command.ai_engine_error_prune(p_apply boolean default false)
returns table (client_key text, simulation_id uuid, pattern_key text, reason text)
language plpgsql
set search_path = ''
as $$
declare
  src record;
begin
  for src in select s.client_key, s.simulations_table from command.ai_engine_error_sources s order by s.client_key loop
    return query execute format(
      $q$
      select m.client_key, m.simulation_id, m.pattern_key,
             case when s.id is null then 'answer row deleted'
                  when s.call_status <> 'answered' then 'now stored as ' || coalesce(s.call_status, 'null')
                  else 'text no longer matches' end
      from command.ai_engine_error_marks m
      left join %s s on s.id = m.simulation_id
      where m.client_key = %L
        and (s.id is null or s.call_status is distinct from 'answered' or command.ai_engine_error_key(s.answer_text) is null)
      $q$,
      src.simulations_table, src.client_key
    );
    if p_apply then
      execute format(
        $q$
        delete from command.ai_engine_error_marks m
        where m.client_key = %L
          and not exists (
            select 1 from %s s
            where s.id = m.simulation_id and s.call_status = 'answered'
              and command.ai_engine_error_key(s.answer_text) is not null
          )
        $q$,
        src.client_key, src.simulations_table
      );
    end if;
  end loop;
end
$$;

revoke all on function command.ai_engine_error_key(text) from public, anon, authenticated;
revoke all on function command.ai_engine_error_scan(timestamptz, boolean, text) from public, anon, authenticated;
revoke all on function command.ai_engine_error_prune(boolean) from public, anon, authenticated;
grant execute on function command.ai_engine_error_key(text) to service_role;
grant execute on function command.ai_engine_error_scan(timestamptz, boolean, text) to service_role;
grant execute on function command.ai_engine_error_prune(boolean) to service_role;

create view public.canvas_ai_error_calls with (security_invoker = true) as
  select m.simulation_id as id, m.audit_run_id, m.sim_id, m.engine, m.pattern_key, p.label, m.stored_at, m.marked_at
  from command.ai_engine_error_marks m
  join command.ai_engine_error_patterns p on p.pattern_key = m.pattern_key
  where m.client_key = 'fender';

comment on view public.canvas_ai_error_calls is
  'FDD A-13: Fender calls stored as answers that are engine errors. The dashboard counts them as error calls.';
revoke all on public.canvas_ai_error_calls from public, anon, authenticated;
grant select on public.canvas_ai_error_calls to authenticated, service_role;

create view ledlenser.canvas_ai_error_calls with (security_invoker = true) as
  select m.simulation_id as id, m.audit_run_id, m.sim_id, m.engine, m.pattern_key, p.label, m.stored_at, m.marked_at
  from command.ai_engine_error_marks m
  join command.ai_engine_error_patterns p on p.pattern_key = m.pattern_key
  where m.client_key = 'ledlenser';

comment on view ledlenser.canvas_ai_error_calls is
  'FDD A-13: Ledlenser calls stored as answers that are engine errors. The dashboard counts them as error calls.';
revoke all on ledlenser.canvas_ai_error_calls from public, anon, authenticated;
grant select on ledlenser.canvas_ai_error_calls to authenticated, service_role;

-- Backfill: mark every stored answer that matches a pattern today (all dates; the last 90 days are
-- the counts in the pull request). Inserts into the new marks table only.
select count(*) as marked
from command.ai_engine_error_scan(null, true, 'migration 20261207120000 (A-13 backfill)')
where not already_marked;
