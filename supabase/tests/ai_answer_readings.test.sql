-- A-12 (20261207193439): answer readings. A client's members read only their own client's
-- readings and coverage; staff read every client; anon executes nothing and signed-in users cannot
-- read the table or the backend view directly; a made-up third client works with no code change;
-- an unknown client is refused.
\set ON_ERROR_STOP 1

begin;

-- A made-up third client, set up the way any new client is: an organization and its mapping row.
insert into command.organizations (id, name, slug, is_platform_org)
values ('00000000-0000-0000-0000-00000000c0e1', 'Test Fishing Rods', 'fishingrods', false);
insert into command.client_organizations (client_key, organization_id, data_schema, set_aside_key)
values ('fishingrods', '00000000-0000-0000-0000-00000000c0e1', 'fishingrods', null);
insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type)
values ('fender', 'p01', 'Best made-up thing under $900 for testing', 'things', 'unbranded_discovery'),
       ('ledlenser', 'l01', 'Best made-up lamp for testing', 'lamps', 'branded_consideration'),
       ('fishingrods', 'q01', 'Best spinning rod for a beginner under $100', 'rods', 'unbranded_discovery')
on conflict do nothing;

delete from command.ai_answer_readings;
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash,
  status, pick, recommended_brand, pick_rule, pick_quote, brands_named, model, reader_version)
values
  ('fender', 'history_run', 'f-1', 'p01', 'chatgpt', '2026-12-01', 'h1', 'read', 'brand', 'Yamaha', 2,
   'Buy Yamaha unless you want the Fender look', '[{"brand":"Yamaha","mentions":3,"words":["Yamaha"]}]', 'claude-haiku-5-5', 'v1'),
  ('fender', 'api_run', 'f-2', 'p01', 'claude_api', '2026-12-02', 'h2', 'read', 'no_clear_pick', null, 3, null, '[]', 'claude-haiku-5-5', 'v1'),
  ('ledlenser', 'history_run', 'l-1', 'l01', 'gemini', '2026-12-01', 'h3', 'error_text', null, null, null, null, '[]', null, 'v1'),
  ('fishingrods', 'api_run', 'q-1', 'q01', 'openai_api', '2026-12-03', 'h4', 'read', 'brand', 'Shimano', 1,
   'My pick is the Shimano Sienna', '[{"brand":"Shimano","mentions":2,"words":["Shimano"]}]', 'claude-haiku-5-5', 'v1');

-- An unknown client is refused. (The fixture drops CHECK constraints on the tables it fills, so
-- the row checks are verified on production after applying; see the migration header.)
do $$ begin
  begin
    insert into command.ai_answer_readings (client_key, call_source, call_id, answer_hash, status, reader_version)
    values ('nobody', 'api_run', 'bad-3', 'x', 'empty', 'v1');
    raise exception 'an unknown client was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- 20261207201046: certainty and its reason are stored with a reading (reader v2), backend only.
update command.ai_answer_readings set certainty = 'unsure', certainty_reason = 'best overall and bottom line differ'
where call_id = 'f-1';
do $$ begin
  if (select certainty from command.ai_answer_readings where call_id = 'f-1') <> 'unsure'
     or (select certainty from command.ai_answer_readings where call_id = 'f-2') is not null then
    raise exception 'certainty not stored as written';
  end if;
  if has_column_privilege('authenticated', 'command.ai_answer_readings', 'certainty', 'select')
     or has_column_privilege('anon', 'command.ai_answer_readings', 'certainty', 'select') then
    raise exception 'certainty is readable directly by anon or signed-in users';
  end if;
end $$;

-- anon executes nothing; signed-in users cannot read the table or the backend view directly.
do $$ begin
  if has_function_privilege('anon', 'public.ai_answer_readings_list(text,timestamptz,timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_reading_coverage(text,timestamptz,timestamptz)', 'execute') then
    raise exception 'anon can execute an answer reading function';
  end if;
  if has_table_privilege('anon', 'command.ai_answer_readings', 'select')
     or has_table_privilege('authenticated', 'command.ai_answer_readings', 'select')
     or has_table_privilege('authenticated', 'command.ai_answer_reader_calls', 'select')
     or has_table_privilege('anon', 'command.ai_answer_reader_calls', 'select') then
    raise exception 'answer readings are readable directly by anon or signed-in users';
  end if;
  if not has_table_privilege('service_role', 'command.ai_answer_readings', 'insert') then
    raise exception 'the reader (service role) cannot write readings';
  end if;
end $$;

-- A Fender Org Lead reads Fender only, with the question type.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from public.ai_answer_readings_list('fender', '2026-11-01', '2026-12-31')) <> 2 then
    raise exception 'fender lead should read 2 fender readings';
  end if;
  if (select question_type from public.ai_answer_readings_list('fender', '2026-11-01', '2026-12-31') where call_id = 'f-1')
     <> 'unbranded_discovery' then
    raise exception 'the reading should carry the stored question type';
  end if;
  if (select count(*) from public.ai_answer_readings_list('ledlenser', '2026-11-01', '2026-12-31')) <> 0
     or (select count(*) from public.ai_answer_readings_list('fishingrods', '2026-11-01', '2026-12-31')) <> 0 then
    raise exception 'fender lead reads another client';
  end if;
  if (select count(*) from public.ai_answer_readings_list('fender', '2026-12-02', '2026-12-31')) <> 1 then
    raise exception 'the window should leave out earlier readings';
  end if;
  if (select answered_shopping from public.ai_answer_reading_coverage('ledlenser', '2026-01-01', '2027-01-01')) <> 0 then
    raise exception 'fender lead counts ledlenser calls';
  end if;
end $$;
reset role;
reset session authorization;

-- A Ledlenser admin reads Ledlenser only.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
do $$ begin
  if (select count(*) from public.ai_answer_readings_list('ledlenser', '2026-11-01', '2026-12-31')) <> 1 then
    raise exception 'ledlenser admin should read 1 ledlenser reading';
  end if;
  if (select count(*) from public.ai_answer_readings_list('fender', '2026-11-01', '2026-12-31')) <> 0 then
    raise exception 'ledlenser admin reads fender';
  end if;
end $$;
reset role;
reset session authorization;

-- A signed-in user with no org reads nothing.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000d1');
do $$ begin
  if (select count(*) from public.ai_answer_readings_list('fender', '2026-11-01', '2026-12-31')) <> 0 then
    raise exception 'a user with no org reads readings';
  end if;
end $$;
reset role;
reset session authorization;

-- Staff read every client, the made-up third client included, through the same function.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.ai_answer_readings_list('fishingrods', '2026-11-01', '2026-12-31')) <> 1 then
    raise exception 'staff should read the third client''s reading';
  end if;
  if (select recommended_brand from public.ai_answer_readings_list('fishingrods', '2026-11-01', '2026-12-31')) <> 'Shimano' then
    raise exception 'third client reading wrong';
  end if;
  if (select count(*) from public.ai_answer_readings_list('ledlenser', '2026-11-01', '2026-12-31')) <> 1 then
    raise exception 'staff should read ledlenser';
  end if;
end $$;
reset role;
reset session authorization;

-- Coverage counts answered shopping calls (not fact-check probes, not errors) against finished readings.
create temporary table expect_cov as
select count(*) as n from command.ai_answer_reader_calls
where client_key = 'fender' and call_status = 'answered' and prompt_kind is distinct from 'probe';
grant select on expect_cov to authenticated;
insert into command.ai_answer_readings (client_key, call_source, call_id, answer_hash, status, reader_version, called_at)
select client_key, call_source, call_id, 'h', 'empty', 'v1', called_at from command.ai_answer_reader_calls
where client_key = 'fender' and call_status = 'answered' and prompt_kind is distinct from 'probe'
limit 1;
create temporary table expect_cov_done as select count(*) as n from command.ai_answer_readings where answer_hash = 'h';
grant select on expect_cov_done to authenticated;

select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select answered_shopping from public.ai_answer_reading_coverage('fender', '-infinity', 'infinity'))
     <> (select n from expect_cov) then
    raise exception 'coverage total does not match the backend view';
  end if;
  if (select covered from public.ai_answer_reading_coverage('fender', '-infinity', 'infinity'))
     <> (select n from expect_cov_done) then
    raise exception 'an empty reading should count as covered (and nothing else should)';
  end if;
end $$;
reset role;
reset session authorization;

-- 20261207210625 (reader v3): escalation, rules version and reuse are stored with a reading, backend only.
update command.ai_answer_readings
set rules_version = 'rules-000000000001', input_hash = 'ih-1', escalated = true,
    first_reading = '{"model":"claude-haiku-5-5","status":"read","pick":"no_clear_pick","certainty":"unsure"}',
    model = 'claude-sonnet-5-5'
where call_id = 'f-1';
insert into command.ai_answer_readings (client_key, call_source, call_id, answer_hash, status, pick, recommended_brand, pick_rule,
  model, reader_version, rules_version, input_hash, reused_from, credits)
values ('fender', 'api_run', 'f-3', 'h1', 'read', 'brand', 'Yamaha', 2, 'claude-sonnet-5-5', 'v3', 'rules-000000000001', 'ih-1',
  'fender/history_run/f-1', 0);
do $$ begin
  if (select count(*) from command.ai_answer_readings where input_hash = 'ih-1' and rules_version = 'rules-000000000001' and status = 'read') <> 2
     or (select escalated from command.ai_answer_readings where call_id = 'f-2')
     or (select first_reading->>'certainty' from command.ai_answer_readings where call_id = 'f-1') <> 'unsure' then
    raise exception 'escalation, reuse or rules version not stored as written';
  end if;
  -- A rules change selects the rows read under other rules.
  if (select count(*) from command.ai_answer_readings where status = 'read' and rules_version is distinct from 'rules-000000000002') <> 4 then
    raise exception 'rows read under other rules are not selectable';
  end if;
  if has_column_privilege('authenticated', 'command.ai_answer_readings', 'first_reading', 'select')
     or has_function_privilege('anon', 'public.ai_answer_reading_coverage_counted(text,timestamptz,timestamptz)', 'execute') then
    raise exception 'v3 columns or the counted coverage gate are open to signed-in users or anon';
  end if;
end $$;

-- The counted coverage gate counts only the types that count toward wins; other types are reported, never
-- required. Expected values come from the backend view as owner.
create temporary table expect_counted as
select count(*) filter (where question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')) as n,
       count(*) filter (where question_type is null or question_type not in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')) as x
from command.ai_answer_reader_calls
where client_key = 'fender' and call_status = 'answered' and prompt_kind is distinct from 'probe';
grant select on expect_counted to authenticated;
delete from command.ai_answer_readings where answer_hash = 'h';
insert into command.ai_answer_readings (client_key, call_source, call_id, answer_hash, status, reader_version, called_at)
select client_key, call_source, call_id, 'h', 'empty', 'v3', called_at from command.ai_answer_reader_calls
where client_key = 'fender' and call_status = 'answered' and prompt_kind is distinct from 'probe'
  and question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery');

select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select answered_counted from public.ai_answer_reading_coverage_counted('fender', '-infinity', 'infinity')) <> (select n from expect_counted)
     or (select excluded from public.ai_answer_reading_coverage_counted('fender', '-infinity', 'infinity')) <> (select x from expect_counted) then
    raise exception 'counted coverage totals do not match the backend view';
  end if;
  -- Every counted call has a reading and no other type does: the gate is met.
  if (select answered_counted <> covered from public.ai_answer_reading_coverage_counted('fender', '-infinity', 'infinity')) then
    raise exception 'unread shopping guidance or product fact calls block the counted gate';
  end if;
end $$;
reset role;
reset session authorization;

-- Brand family (decision 218): the reader keeps a sister brand as written (Squier); the outcome read
-- applies the client's stored brand family, so a Squier pick is a Fender win. No client names in code:
-- the made-up third client gets outcomes once staff store its family.
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash,
  status, pick, recommended_brand, pick_rule, pick_quote, model, reader_version)
values ('fender', 'api_run', 'f-4', 'p01', 'gemini', '2026-12-04', 'h5', 'read', 'brand', 'Squier', 1, 'Get the Squier', 'claude-haiku-5-5', 'v4');
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'f-4') <> 'win'
     or (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'f-1') <> 'loss'
     or (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'f-2') <> 'no_clear_pick' then
    raise exception 'fender outcomes wrong: a Squier pick must be a Fender win, Yamaha a loss';
  end if;
  if not (select counts_toward_wins from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'f-4') then
    raise exception 'an unbranded discovery reading should count toward wins';
  end if;
  if (select count(*) from public.ai_answer_reading_outcomes('ledlenser', '2026-11-01', '2026-12-31')) <> 0 then
    raise exception 'fender lead reads ledlenser outcomes';
  end if;
  if has_table_privilege('authenticated', 'command.client_brand_family', 'select') then
    raise exception 'the brand family table is readable directly by signed-in users';
  end if;
end $$;
reset role;
reset session authorization;

select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select outcome from public.ai_answer_reading_outcomes('ledlenser', '2026-11-01', '2026-12-31') where call_id = 'l-1') <> 'not_an_answer' then
    raise exception 'an error_text reading should be not_an_answer';
  end if;
  if (select outcome from public.ai_answer_reading_outcomes('fishingrods', '2026-11-01', '2026-12-31') where call_id = 'q-1') is not null then
    raise exception 'a client with no stored brand family should get no win or loss';
  end if;
end $$;
reset role;
reset session authorization;
insert into command.client_brand_family (client_key, brand, added_by) values ('fishingrods', 'Shimano', 'test');
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select outcome from public.ai_answer_reading_outcomes('fishingrods', '2026-11-01', '2026-12-31') where call_id = 'q-1') <> 'win' then
    raise exception 'the third client''s stored family should make its pick a win';
  end if;
end $$;
reset role;
reset session authorization;
do $$ begin
  if has_function_privilege('anon', 'public.ai_answer_reading_outcomes(text,timestamptz,timestamptz)', 'execute') then
    raise exception 'anon can execute the outcomes read';
  end if;
end $$;

-- A Ledlenser admin gets nothing from Fender's gate.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
do $$ begin
  if (select answered_counted + excluded from public.ai_answer_reading_coverage_counted('fender', '-infinity', 'infinity')) <> 0 then
    raise exception 'ledlenser admin counts fender calls';
  end if;
end $$;
reset role;
reset session authorization;

rollback;
