-- Core migration Phase 4 (20261208195946): core.record_ai_runs copies a closed audit run (reading_run, one
-- llm_run per engine, answers, citations, fact-check plan) once, skips a running run, refreshes a copied run's
-- published flag, adds nothing on a retry or from the catch-up copy, and refuses authenticated. Rolled back.
\set ON_ERROR_STOP 1
begin;

-- Copy whatever the local database already holds first, so the last check sees only this test's rows.
select migration.bf_ai('ledlenser', current_date);

insert into ledlenser.audit_runs (id, started_at, status, run_kind, run_state, expected_calls, answered_calls, is_published)
values ('00000000-0000-4000-8000-0000000000a1', '2027-04-01 08:00+00', 'completed', 'ai_simulation', 'partial', 3, 3, false),
       ('00000000-0000-4000-8000-0000000000a2', '2027-04-02 08:00+00', 'running', 'ai_simulation', 'running', 1, 0, false);
insert into ledlenser.ai_simulations (id, audit_run_id, sim_id, category, prompt, engine, prompt_key, answer_text, outcome, winner, created_at)
values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 1, 'c', 'p', 'chatgpt', 'test_k1', 'a1', 'brand_win', 'Ledlenser', '2027-04-01 08:01+00'),
       ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1', 2, 'c', 'p', 'chatgpt', 'test_k1', 'a2', 'competitor_win', 'Fenix', '2027-04-01 08:02+00'),
       ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a1', 3, 'c', 'p', 'gemini', 'test_k1', 'a3', 'unresolved', 'Unclear', '2027-04-01 08:03+00'),
       ('00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-0000000000a2', 1, 'c', 'p', 'gemini', 'test_k1', 'a4', 'brand_win', 'Ledlenser', '2027-04-02 08:01+00');
insert into ledlenser.ai_citations (simulation_id, audit_run_id, position, url, domain)
values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 1, 'https://x.test/1', 'x.test'),
       ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 2, 'https://x.test/2', 'x.test');
insert into ledlenser.ai_probe_plan (audit_run_id, prompt_key, repeat_no, asin, spec_field, question, expected_value)
values ('00000000-0000-4000-8000-0000000000a1', 'test_probe', 1, 'BTESTAI001', 'IP RATING', 'q?', 'IP68');

do $$
declare r record;
  a1 constant uuid := '00000000-0000-4000-8000-0000000000a1';
  a2 constant uuid := '00000000-0000-4000-8000-0000000000a2';
  rr uuid;
begin
  select * into r from core.record_ai_runs('ledlenser', array[a1, a2]);
  if (r.runs, r.answers, r.citations, r.probe_plans) <> (1, 3, 2, 1) then raise exception 'first call: %', r; end if;
  select x.new_id into rr from migration.crosswalk x where x.legacy_table = 'audit_runs' and x.legacy_pk = a1::text;
  if (select count(*) from core.llm_run where reading_run_id = rr) <> 2 then raise exception 'expected one llm_run per engine'; end if;
  if (select detail->>'phase' from core.reading_run where id = rr) <> '4' then raise exception 'phase not 4'; end if;
  if exists (select 1 from migration.crosswalk x where x.legacy_table = 'audit_runs' and x.legacy_pk = a2::text) then
    raise exception 'a running run was copied';
  end if;
  if (select outcome from core.llm_answer a join migration.crosswalk x on x.new_id = a.id
      where x.legacy_pk = '00000000-0000-4000-8000-0000000000b1') <> 'client_win' then
    raise exception 'brand_win not mapped to client_win';
  end if;

  -- A retry adds nothing; a publish is refreshed.
  update ledlenser.audit_runs set is_published = true where id = a1;
  select * into r from core.record_ai_runs('ledlenser', array[a1]);
  if (r.runs, r.answers, r.citations, r.probe_plans) <> (0, 0, 0, 0) then raise exception 'retry: %', r; end if;
  if (select detail->'is_published' from core.reading_run where id = rr) <> 'true'::jsonb then raise exception 'publish not refreshed'; end if;

  -- Once the running run closes it is copied.
  update ledlenser.audit_runs set run_state = 'completed', status = 'completed' where id = a2;
  select * into r from core.record_ai_runs('ledlenser', array[a2]);
  if (r.runs, r.answers) <> (1, 1) then raise exception 'closed run: %', r; end if;
end $$;

-- The catch-up copy adds nothing on top.
do $$
declare r record;
begin
  select * into r from migration.bf_ai('ledlenser', current_date);
  if r.core_count <> 0 then raise exception 'catch-up copied answers already written: %', r; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_ai_runs('ledlenser', '{}');
  raise exception 'authenticated could call record_ai_runs';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
