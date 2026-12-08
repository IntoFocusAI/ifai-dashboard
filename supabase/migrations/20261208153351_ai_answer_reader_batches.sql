-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12: the answer brand reader runs direct on Anthropic's Message Batches API from a scheduled GitHub
-- Actions job (scripts/a12-batch-reader.ts, .github/workflows/a12-batch-reader.yml). Brian Magazu approved
-- Batch over Toolbelt on 8 Dec 2026; Brian Watson chose GitHub Actions. Spec: docs/answer-brand-reader.md,
-- "Running on the Batch API".
--
-- ADDITIVE ONLY. One new table and one new function. No existing table, view, function, grant or row is
-- changed.
--
-- command.ai_answer_reader_batches: one row per batch the job submitted, so each run picks up where the last
--   one left off. items lists what each request in the batch is for (the call, its hashes, the stage and try,
--   the first model's reading when the request is an escalation, and the calls that share its input). usage
--   and cost_usd log the tokens and the cost when the batch is collected. client_keys lists the clients in it.
--   Backend only: RLS on with a staff-only read policy (for the catalog guard) and no grant to anon or
--   authenticated; service_role reads, inserts and updates it.
--
-- command.ai_answer_reader_queue(...): the reader's due queue, the same query as the wrench
--   ai_answer_brand_reader v4 (answered calls of the counted types, probes excluded, with no reading, a changed
--   answer or input, a failed reading due a retry, or with p_rules_refresh a read row under other rules;
--   newest 3 days first, newest first, then the backlog oldest first), plus:
--     p_skip    'client_key/call_source/call_id' keys to leave out (calls already in a batch in flight);
--     p_offset  paging, so each request stays under the API's 8-second statement limit;
--     p_call_ids with p_force: those calls whatever their state (the job re-reads the text of the calls in a
--               collected batch). The answer and input hashes are computed only for the page returned.
--   One change from the wrench's SQL that gives the same result faster: the A-13 error mark check compares
--   simulation_id with call_id::uuid (uses the key) instead of simulation_id::text with call_id. Call ids
--   are uuids in all four call tables; a call id that is not a uuid gives false, as before.
--   SECURITY DEFINER with an empty search path; executable by service_role only.
--
-- Check after applying:
--   select count(*) from command.ai_answer_reader_batches;                                  -- 0
--   select count(*) from command.ai_answer_reader_queue('rules-b14ab5cb9c94', 30, p_limit => 10); -- 10
--   select has_function_privilege('anon', 'command.ai_answer_reader_queue(text,integer,text[],text[],boolean,boolean,boolean,text[],integer,integer)', 'execute'); -- false
--
-- Undo:
--   drop function if exists command.ai_answer_reader_queue(text, integer, text[], text[], boolean, boolean, boolean, text[], integer, integer);
--   drop table if exists command.ai_answer_reader_batches;
--   notify pgrst, 'reload schema';
--
-- Applied: 8 Dec 2026 15:33 UTC by Worker A-12 (Claude) for Brian Watson (he approved this additive migration;
-- Brian Magazu approved the Batch plan), after the local database tests passed, with Toolbelt apply_migration
-- (Fender workspace Supabase connector), name ai_answer_reader_batches; recorded version 20261208153351.
-- Production only. Checked after applying: the table exists with 0 rows, the queue returns 10 rows for
-- p_limit 10, anon cannot execute the function, authenticated cannot select the table, service_role can insert.

begin;

create table command.ai_answer_reader_batches (
  id bigint generated always as identity primary key,
  anthropic_batch_id text not null unique,
  kind text not null check (kind in ('first', 'followup')),
  status text not null default 'submitted' check (status in ('submitted', 'collected', 'abandoned')),
  rules_version text not null,
  reader_version text not null,
  client_keys text[] not null default '{}',
  request_count integer not null check (request_count > 0),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  parent_batch_ids text[] not null default '{}',
  submitted_at timestamptz not null default now(),
  ended_at timestamptz,
  collected_at timestamptz,
  usage jsonb check (usage is null or jsonb_typeof(usage) = 'object'),
  cost_usd numeric,
  run_url text,
  note text check (note is null or char_length(note) <= 2000)
);
create index ai_answer_reader_batches_open_idx on command.ai_answer_reader_batches (submitted_at) where status = 'submitted';
create index ai_answer_reader_batches_parents_idx on command.ai_answer_reader_batches using gin (parent_batch_ids);
comment on table command.ai_answer_reader_batches is
  'A-12: Message Batches the answer brand reader job submitted (scripts/a12-batch-reader.ts). items maps each request to its call and stage; usage and cost_usd are logged when collected. Backend only.';

alter table command.ai_answer_reader_batches enable row level security;
-- Staff only, and no grant to authenticated, so this policy is for the catalog guard (every client table has a
-- membership read policy). client_keys lists the clients whose calls are in the batch.
create policy staff_read on command.ai_answer_reader_batches
  for select to authenticated using (command.is_intofocus_admin()
    and (select coalesce(bool_and(command.can_read_client_key(k)), true) from unnest(client_keys) k));
revoke all on command.ai_answer_reader_batches from public, anon, authenticated;
grant select, insert, update on command.ai_answer_reader_batches to service_role;

create function command.ai_answer_reader_queue(
  p_rules_version text,
  p_days integer default 30,
  p_client_keys text[] default null,
  p_call_ids text[] default null,
  p_force boolean default false,
  p_rules_refresh boolean default false,
  p_reuse boolean default true,
  p_skip text[] default null,
  p_limit integer default 500,
  p_offset integer default 0
)
returns table (
  client_key text, call_source text, call_id text, audit_run_id uuid, prompt_key text, prompt_text text,
  question_type text, engine text, called_at timestamptz, answer_text text, h text, ih text,
  prev_attempts integer, prev_status text, error_marked boolean, reusable jsonb
)
language sql stable security definer set search_path = '' as $$
  with c as (
    select c.client_key, c.call_source, c.call_id, c.audit_run_id, c.prompt_key, c.prompt_text, c.question_type,
           c.engine, c.called_at, c.answer_text
    from command.ai_answer_reader_calls c
    where c.client_key in (select o.client_key from command.client_organizations o
                           where p_client_keys is null or o.client_key = any (p_client_keys))
      and c.call_status = 'answered' and c.prompt_kind is distinct from 'probe'
      and c.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')
      and case when p_call_ids is not null then c.call_id = any (p_call_ids)
               else c.called_at > now() - make_interval(days => greatest(1, least(90, p_days))) end
      and (p_skip is null or not (c.client_key || '/' || c.call_source || '/' || c.call_id = any (p_skip)))
  ),
  due as (
    select c.*, coalesce(r.attempts, 0)::integer as prev_attempts, r.status as prev_status
    from c left join command.ai_answer_readings r
      on r.client_key = c.client_key and r.call_source = c.call_source and r.call_id = c.call_id
    where p_force
       or r.call_id is null
       or r.answer_hash <> encode(sha256(convert_to(coalesce(c.answer_text, ''), 'UTF8')), 'hex')
       or (r.input_hash is not null and r.input_hash <> encode(sha256(convert_to(coalesce(c.question_type, '') || '|'
             || coalesce(c.prompt_text, '') || '|' || coalesce(c.answer_text, ''), 'UTF8')), 'hex'))
       or (r.status = 'failed' and r.attempts < 3 and r.read_at < now() - interval '20 minutes')
       or (p_rules_refresh and r.status = 'read' and r.rules_version is distinct from p_rules_version)
    order by (c.called_at > now() - interval '3 days') desc,
      case when c.called_at > now() - interval '3 days' then -extract(epoch from c.called_at) else extract(epoch from c.called_at) end,
      c.call_id
    limit greatest(1, least(5000, p_limit)) offset greatest(0, p_offset)
  ),
  hashed as (
    select d.*, encode(sha256(convert_to(coalesce(d.answer_text, ''), 'UTF8')), 'hex') as h,
           encode(sha256(convert_to(coalesce(d.question_type, '') || '|' || coalesce(d.prompt_text, '') || '|'
             || coalesce(d.answer_text, ''), 'UTF8')), 'hex') as ih
    from due d
  )
  select x.client_key, x.call_source, x.call_id, x.audit_run_id, x.prompt_key, x.prompt_text, x.question_type,
         x.engine, x.called_at, x.answer_text, x.h, x.ih, x.prev_attempts, x.prev_status,
         exists (select 1 from command.ai_engine_error_marks m
                 where m.simulation_id = case when x.call_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                              then x.call_id::uuid end) as error_marked,
         case when p_reuse then (
           select to_jsonb(p) from command.ai_answer_readings p
           where p.input_hash = x.ih and p.rules_version = p_rules_version and p.status = 'read'
             and not (p.client_key = x.client_key and p.call_source = x.call_source and p.call_id = x.call_id)
           order by p.read_at desc limit 1) end as reusable
  from hashed x
  order by (x.called_at > now() - interval '3 days') desc,
    case when x.called_at > now() - interval '3 days' then -extract(epoch from x.called_at) else extract(epoch from x.called_at) end,
    x.call_id
$$;
comment on function command.ai_answer_reader_queue(text, integer, text[], text[], boolean, boolean, boolean, text[], integer, integer) is
  'A-12: the answer brand reader''s due queue (same query as the Toolbelt wrench ai_answer_brand_reader v4), paged, with in-flight calls left out. Used by scripts/a12-batch-reader.ts. Backend only.';
revoke all on function command.ai_answer_reader_queue(text, integer, text[], text[], boolean, boolean, boolean, text[], integer, integer) from public, anon, authenticated;
grant execute on function command.ai_answer_reader_queue(text, integer, text[], text[], boolean, boolean, boolean, text[], integer, integer) to service_role;

commit;

notify pgrst, 'reload schema';
