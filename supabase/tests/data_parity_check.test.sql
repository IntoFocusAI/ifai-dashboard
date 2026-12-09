-- X-40 data parity (20261208165746): public.data_parity_check lists, per feed, engine or source and
-- client, the latest row and the rows in the window, and fails a client that lacks a source another
-- client has (the 8 Dec Ledlenser API fact-check gap), unless staff stated a reason. A made-up third
-- client fails every expected source. Only staff (and the owner / service_role) run it or edit
-- reasons; anon executes nothing; the reasons table is not readable by signed-in users.
\set ON_ERROR_STOP 1

-- Everything here is rolled back at the end, so later test files see the fixture unchanged.
begin;

do $$ begin
  if has_function_privilege('anon', 'public.data_parity_check(integer,integer)', 'execute')
     or has_function_privilege('anon', 'public.data_parity_reason_set(text,text,text,text)', 'execute')
     or has_function_privilege('anon', 'public.data_parity_reason_clear(text,text,text)', 'execute') then
    raise exception 'anon can execute a data parity function';
  end if;
  if has_table_privilege('authenticated', 'command.data_parity_reasons', 'select')
     or has_table_privilege('anon', 'command.data_parity_reasons', 'select') then
    raise exception 'signed-in users or anon can read command.data_parity_reasons directly';
  end if;
  if (select count(*) from command.data_parity_reasons where client_key = 'ledlenser' and feed = 'retail_prices') <> 3 then
    raise exception 'the three seeded Ledlenser retailer reasons are missing';
  end if;
end $$;

-- Fender has fact checks on a made-up API engine; Ledlenser has none (the 8 Dec gap, by shape).
insert into command.fmic_ai_simulations (id, sim_id, category, prompt, fender_win_rate, hallucination_flag,
  created_at, updated_at, attempt_no, engine, prompt_kind, call_status)
values (gen_random_uuid(), 990001, 'test', 'q', 0, false, now() - interval '1 day', now(), 1, 'zz_parity_api', 'probe', 'answered'),
       (gen_random_uuid(), 990002, 'test', 'q', 0, false, now() - interval '1 day', now(), 1, 'zz_parity_reason', 'probe', 'answered'),
       (gen_random_uuid(), 990003, 'test', 'q', 0, false, now() - interval '2 days', now(), 1, 'zz_parity_old', 'probe', 'answered'),
       -- An error call is not data.
       (gen_random_uuid(), 990004, 'test', 'q', 0, false, now() - interval '1 day', now(), 1, 'zz_parity_err', 'probe', 'error');
-- Ledlenser asked zz_parity_old, but 45 days ago.
insert into ledlenser.ai_simulations (id, sim_id, category, prompt, brand_win_rate, hallucination_flag,
  created_at, updated_at, attempt_no, engine, prompt_kind, call_status)
values (gen_random_uuid(), 990003, 'test', 'q', 0, false, now() - interval '45 days', now(), 1, 'zz_parity_old', 'probe', 'answered');

-- A made-up third client.
insert into command.organizations (id, name, slug, is_platform_org)
values ('00000000-0000-0000-0000-00000000c0e3', 'Test Parity Client', 'parity-test', false);
insert into command.client_organizations (client_key, organization_id, data_schema, set_aside_key)
values ('paritytest', '00000000-0000-0000-0000-00000000c0e3', 'paritytest', null);

create temporary table r as select * from public.data_parity_check();

do $$
declare x record;
begin
  -- Fender passes, Ledlenser fails with a "needs fix" reason, the third client fails too.
  select * into x from r where feed = 'ai_fact_checks' and source = 'zz_parity_api' and client_key = 'fender';
  if x is null or not x.passed or x.rows_in_window <> 1 or x.latest_at is null or x.reason is not null then
    raise exception 'fender zz_parity_api row wrong: %', x;
  end if;
  select * into x from r where feed = 'ai_fact_checks' and source = 'zz_parity_api' and client_key = 'ledlenser';
  if x is null or x.passed or x.rows_in_window <> 0 or x.reason not like 'Needs fix:%another client has this source%' then
    raise exception 'ledlenser gap not caught: %', x;
  end if;
  select * into x from r where feed = 'ai_fact_checks' and source = 'zz_parity_api' and client_key = 'paritytest';
  if x is null or x.passed then raise exception 'third client gap not caught: %', x; end if;
  -- Old data: latest shown, no rows in the window, fail with the latest date.
  select * into x from r where feed = 'ai_fact_checks' and source = 'zz_parity_old' and client_key = 'ledlenser';
  if x is null or x.passed or x.latest_at is null or x.reason not like 'Needs fix: no rows in the last 30 days (latest %' then
    raise exception 'stale ledlenser source wrong: %', x;
  end if;
  -- Error calls do not make a source expected.
  if exists (select 1 from r where source = 'zz_parity_err') then
    raise exception 'an error call counted as data';
  end if;
end $$;

-- A wider window counts the 45-day-old row.
do $$ begin
  if not (select passed from public.data_parity_check(60, 90)
          where feed = 'ai_fact_checks' and source = 'zz_parity_old' and client_key = 'ledlenser') then
    raise exception 'a 60-day window did not count a 45-day-old row';
  end if;
  begin
    perform public.data_parity_check(0, 90);
    raise exception 'a zero-day window was accepted';
  exception when raise_exception then
    if sqlerrm not like 'p_days must be%' then raise; end if;
  end;
end $$;

-- A Fender Org Lead can neither run the check nor state a reason.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  begin
    perform public.data_parity_check();
    raise exception 'an org lead ran the parity check';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.data_parity_reason_set('ai_fact_checks', 'zz_parity_reason', 'ledlenser', 'Not wanted here');
    raise exception 'an org lead stated a reason';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- Staff state a reason: the gap passes with it; clearing it fails again. '*' covers every client.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$
declare x record;
begin
  perform public.data_parity_reason_set('ai_fact_checks', 'zz_parity_reason', 'ledlenser', 'Test: this engine is Fender only.');
  select * into x from public.data_parity_check() where source = 'zz_parity_reason' and client_key = 'ledlenser';
  if not x.passed or x.reason <> 'Stated reason: Test: this engine is Fender only.' then
    raise exception 'stated reason not applied: %', x;
  end if;
  -- A reason on a client that has data is reported as no longer needed.
  perform public.data_parity_reason_set('ai_fact_checks', 'zz_parity_reason', 'fender', 'Test: stale reason here.');
  select * into x from public.data_parity_check() where source = 'zz_parity_reason' and client_key = 'fender';
  if not x.passed or x.reason not like 'Has data; the stated reason is no longer needed:%' then
    raise exception 'stale reason not reported: %', x;
  end if;
  perform public.data_parity_reason_clear('ai_fact_checks', 'zz_parity_reason', 'ledlenser');
  select * into x from public.data_parity_check() where source = 'zz_parity_reason' and client_key = 'ledlenser';
  if x.passed then raise exception 'cleared reason still passes: %', x; end if;
  perform public.data_parity_reason_set('ai_fact_checks', 'zz_parity_reason', '*', 'Test: every client.');
  if exists (select 1 from public.data_parity_check() where source = 'zz_parity_reason' and not passed) then
    raise exception 'a * reason did not cover every client';
  end if;
  begin
    perform public.data_parity_reason_set('ai_fact_checks', 'x', 'no-such-client', 'Some reason');
    raise exception 'a reason was stated for an unknown client';
  exception when raise_exception then
    if sqlerrm not like 'Unknown client%' then raise; end if;
  end;
  begin
    perform public.data_parity_reason_set('ai_fact_checks', 'x', 'ledlenser', 'no');
    raise exception 'a too-short reason was accepted';
  exception when raise_exception then
    if sqlerrm not like 'A reason must be%' then raise; end if;
  end;
end $$;
reset role;
reset session authorization;

-- The 8 Dec fix closes the gap: a Ledlenser API fact check makes both clients pass.
insert into ledlenser.ai_simulations (id, sim_id, category, prompt, brand_win_rate, hallucination_flag,
  created_at, updated_at, attempt_no, engine, prompt_kind, call_status)
values (gen_random_uuid(), 990001, 'test', 'q', 0, false, now(), now(), 1, 'zz_parity_api', 'probe', 'answered');
do $$ begin
  if exists (select 1 from public.data_parity_check()
             where source = 'zz_parity_api' and client_key in ('fender', 'ledlenser') and not passed) then
    raise exception 'gap still reported after the ledlenser row';
  end if;
end $$;

rollback;
