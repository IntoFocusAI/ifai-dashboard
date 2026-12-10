-- A-08 (20261207160000): one question store for every client.
-- Staff add and edit questions for any client, a made-up third client included, with no code or
-- migration per client; members read only their own client's list; nobody else writes; every
-- change is a new version, and history says which fields changed.
\set ON_ERROR_STOP 1

-- Everything here is rolled back at the end, so later test files see the fixture unchanged.
begin;

-- A made-up third client, set up the way any new client is: an organization and its mapping row.
insert into command.organizations (id, name, slug, is_platform_org)
values ('00000000-0000-0000-0000-00000000c0e1', 'Test Fishing Rods', 'fishingrods', false);
insert into command.client_organizations (client_key, organization_id, data_schema, set_aside_key)
values ('fishingrods', '00000000-0000-0000-0000-00000000c0e1', 'fishingrods', null);
-- Fender starts with copied questions, as on production.
insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type, prompt_kind, probe_mode)
values ('fender', 'p01', 'Best made-up thing under $900 for testing', 'things', 'unbranded_discovery', 'commercial', 'fixed'),
       ('fender', 'p35', 'Rotating catalog fact check slot A: question per run in x.y', 'facts', 'product_fact', 'probe', 'rotating');
insert into command.client_question_versions (client_key, prompt_key, version_no, action, prompt_text, category,
  question_type, prompt_kind, probe_mode, active, source)
select client_key, prompt_key, 1, 'import', prompt_text, category, question_type, prompt_kind, probe_mode, active, 'test'
from command.client_questions where client_key = 'fender';

-- anon can execute none of the functions; signed-in users cannot read the tables directly.
do $$ begin
  if has_function_privilege('anon', 'public.client_question_save(text,text,text,text,text)', 'execute')
     or has_function_privilege('anon', 'public.client_question_set_active(text,text,boolean)', 'execute')
     or has_function_privilege('anon', 'public.client_questions_list(text)', 'execute')
     or has_function_privilege('anon', 'public.client_question_versions_list(text,text)', 'execute') then
    raise exception 'anon can execute a client question function';
  end if;
  if has_table_privilege('authenticated', 'command.client_questions', 'select')
     or has_table_privilege('authenticated', 'command.client_question_battery', 'select') then
    raise exception 'signed-in users can read the question tables directly';
  end if;
end $$;

-- A client's Org Lead cannot write.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  begin
    perform public.client_question_save('fender', null, 'Best made-up thing for a lead to add', 'things', 'unbranded_discovery');
    raise exception 'an org lead added a question';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.client_question_set_active('fender', 'p01', false);
    raise exception 'an org lead removed a question';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- Staff write for every client through the same functions.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$
declare k text; n int;
begin
  k := public.client_question_save('fender', null, 'Best made-up thing for a beginner under $300', 'things', 'unbranded_discovery');
  if k <> 'p36' then raise exception 'fender key %, expected p36 (its own letter, next number)', k; end if;
  k := public.client_question_save('fishingrods', null, 'Best spinning rod for a beginner under $100', 'spinning rods', 'unbranded_discovery');
  if k <> 'q01' then raise exception 'third client key %, expected q01', k; end if;
  k := public.client_question_save('fishingrods', null, 'Brand A or Brand B spinning rod for a beginner on a budget?', 'spinning rods', 'branded_consideration');
  if k <> 'q02' then raise exception 'third client second key %, expected q02', k; end if;
  k := public.client_question_save('ledlenser', null, 'Best made-up lamp for a night walk', 'lamps', 'unbranded_discovery');
  if k <> 'q01' then raise exception 'a client with no questions starts at q01, got %', k; end if;

  -- Type only: a new version, wording_since unchanged.
  perform public.client_question_save('fishingrods', 'q01', 'Best spinning rod for a beginner under $100', 'spinning rods', 'shopping_guidance');
  -- Wording: another version.
  perform public.client_question_save('fishingrods', 'q01', 'Best spinning rod for a beginner under $120', 'spinning rods', 'shopping_guidance');
  -- No change: no version.
  perform public.client_question_save('fishingrods', 'q01', 'Best spinning rod for a beginner under $120', 'spinning rods', 'shopping_guidance');
  perform public.client_question_set_active('fishingrods', 'q02', false);
  perform public.client_question_set_active('fishingrods', 'q02', true);

  select count(*) into n from public.client_question_versions_list('fishingrods', 'q01');
  if n <> 3 then raise exception 'q01 has % versions, expected 3 (add, type, wording)', n; end if;
  if (select changed from public.client_question_versions_list('fishingrods', 'q01') where version_no = 2) <> array['type'] then
    raise exception 'version 2 should record a type change only';
  end if;
  if (select changed from public.client_question_versions_list('fishingrods', 'q01') where version_no = 3) <> array['wording'] then
    raise exception 'version 3 should record a wording change only';
  end if;
  if (select string_agg(action, ',' order by version_no) from public.client_question_versions_list('fishingrods', 'q02')) <> 'add,remove,restore' then
    raise exception 'q02 history should be add, remove, restore';
  end if;
  if (select version_no from public.client_questions_list('fishingrods') where prompt_key = 'q01') <> 3 then
    raise exception 'q01 current version should be 3';
  end if;

  -- Refusals.
  begin
    perform public.client_question_save('fishingrods', null, 'best spinning rod for a beginner under $120', 'x', 'unbranded_discovery');
    raise exception 'duplicate wording accepted';
  exception when raise_exception then
    if sqlerrm not like 'Another question%' then raise; end if;
  end;
  begin
    perform public.client_question_save('fishingrods', null, 'Best fly rod for a river trip', 'x', 'winner');
    raise exception 'unknown type accepted';
  exception when raise_exception then
    if sqlerrm <> 'Pick a question type.' then raise; end if;
  end;
  begin
    perform public.client_question_save('fender', 'p35', 'Rotating catalog fact check slot A: something else', 'facts', 'product_fact');
    raise exception 'rotating fact check wording edited';
  exception when raise_exception then
    if sqlerrm not like 'A rotating fact check%' then raise; end if;
  end;
  begin
    perform public.client_question_save('nobody', null, 'Best thing for a client that does not exist', 'x', 'unbranded_discovery');
    raise exception 'unknown client accepted';
  exception when raise_exception then
    if sqlerrm not like 'Unknown client%' then raise; end if;
  end;
end $$;
reset role;
reset session authorization;

-- wording_since moves on a wording change only.
do $$ begin
  if (select wording_since from command.client_questions where client_key = 'fishingrods' and prompt_key = 'q01')
     <> (select edited_at from command.client_question_versions where client_key = 'fishingrods' and prompt_key = 'q01' and version_no = 3) then
    raise exception 'wording_since should be the time of the wording change';
  end if;
end $$;

-- Members read their own client's list only; history is staff only.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from public.client_questions_list('fender')) <> 3 then raise exception 'fender lead should see 3 fender questions'; end if;
  if (select count(*) from public.client_questions_list('ledlenser')) <> 0 then raise exception 'fender lead sees ledlenser questions'; end if;
  if (select count(*) from public.client_questions_list('fishingrods')) <> 0 then raise exception 'fender lead sees another client'; end if;
  if (select count(*) from public.client_question_versions_list('fender', null)) <> 0 then raise exception 'a member reads history'; end if;
end $$;
reset role;
reset session authorization;

select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000d1');
do $$ begin
  if (select count(*) from public.client_questions_list('fender')) <> 0 then raise exception 'a user with no org reads questions'; end if;
end $$;
reset role;
reset session authorization;

-- The collectors' view: battery names, types turned into the stored role and headline group.
do $$ begin
  if (select analytical_intent || '/' || headline_denominator from command.client_question_battery
      where client_key = 'fender' and prompt_key = 'p35') <> 'product_fact_probe/excluded' then
    raise exception 'a fact check should read as product_fact_probe / excluded';
  end if;
  if (select analytical_intent || '/' || headline_denominator from command.client_question_battery
      where client_key = 'fishingrods' and prompt_key = 'q02') <> 'branded_consideration/branded_consideration' then
    raise exception 'branded consideration should count in its own headline group';
  end if;
  if (select headline_denominator from command.client_question_battery
      where client_key = 'fishingrods' and prompt_key = 'q01') <> 'excluded' then
    raise exception 'shopping guidance should be left out of the headline';
  end if;
  if command.client_question_set_hash('fishingrods') is null then raise exception 'no hash for the third client'; end if;
end $$;

rollback;
