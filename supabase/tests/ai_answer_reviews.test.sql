-- A-12 expert check (20261207214400): the Monday set (flip list with cap and overflow, a repeatable sample
-- of Unbranded Discovery readings only, reviewed and reused readings left out, a made-up third client with
-- no code change), the importer's validation (all or nothing, idempotent), the expert's call replacing the
-- reader's in ai_answer_readings_reviewed, and access: staff and backend only for the set and the importer,
-- members read only their own client's reviewed readings, anon nothing.
\set ON_ERROR_STOP 1

begin;

insert into command.organizations (id, name, slug, is_platform_org)
values ('00000000-0000-0000-0000-00000000c0e1', 'Test Fishing Rods', 'fishingrods', false);
insert into command.client_organizations (client_key, organization_id, data_schema, set_aside_key)
values ('fishingrods', '00000000-0000-0000-0000-00000000c0e1', 'fishingrods', null);
insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type)
values ('fender', 'rv-u', 'Best made-up thing under $900', 'things', 'unbranded_discovery'),
       ('fender', 'rv-b', 'Is a made-up Fender thing worth it', 'things', 'branded_consideration'),
       ('fishingrods', 'rv-q', 'Best spinning rod under $100', 'rods', 'unbranded_discovery')
on conflict do nothing;

delete from command.ai_answer_reviews;
delete from command.ai_answer_readings;
-- Fender: 30 sure unbranded readings this week (sample pool), 25 unsure ones that name Squier (flips),
-- 3 unsure ones that name no family brand (not flips), 5 branded-consideration readings (never in the set),
-- one reused reading (never in the set), one older unsure flip (backlog).
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash, status,
  pick, recommended_brand, pick_rule, pick_quote, brands_named, model, reader_version, read_at, certainty, rules_version)
select 'fender', 'api_run', 'sure-' || g, 'rv-u', 'chatgpt', '2026-12-05'::timestamptz + g * interval '1 minute', 'h-sure-' || g, 'read',
       'brand', 'Yamaha', 1, 'Buy the Yamaha', '[{"brand":"Yamaha","mentions":2,"words":["Yamaha"]}]'::jsonb, 'claude-haiku-5-5', 'v3',
       '2026-12-05'::timestamptz, 'sure', 'rules-a'
from generate_series(1, 30) g
union all
select 'fender', 'api_run', 'flip-' || g, 'rv-u', 'gemini', '2026-12-04'::timestamptz + g * interval '1 minute', 'h-flip-' || g, 'read',
       'brand', 'Yamaha', 2, 'Yamaha unless you want the look', '[{"brand":"Yamaha","mentions":2,"words":["Yamaha"]},{"brand":"Squire","mentions":1,"words":["Squier","Affinity"]}]',
       'claude-sonnet-5-5', 'v3', '2026-12-04', 'unsure', 'rules-a'
from generate_series(1, 25) g
union all
select 'fender', 'history_run', 'rival-' || g, 'rv-u', 'claude', '2026-12-04', 'h-rival-' || g, 'read',
       'no_clear_pick', null, 3, null, '[{"brand":"Yamaha","mentions":1,"words":["Yamaha"]},{"brand":"Ibanez","mentions":1,"words":["Ibanez"]}]',
       'claude-sonnet-5-5', 'v3', '2026-12-04', 'unsure', 'rules-a'
from generate_series(1, 3) g
union all
select 'fender', 'history_run', 'branded-' || g, 'rv-b', 'claude', '2026-12-04', 'h-branded-' || g, 'read',
       'brand', 'Fender', 5, 'Yes, the Fender', '[{"brand":"Fender","mentions":3,"words":["Fender"]}]',
       'claude-sonnet-5-5', 'v3', '2026-12-04', 'unsure', 'rules-a'
from generate_series(1, 5) g;
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash, status,
  pick, recommended_brand, pick_rule, pick_quote, brands_named, model, reader_version, read_at, certainty, rules_version, reused_from)
values ('fender', 'history_run', 'reused-1', 'rv-u', 'chatgpt', '2026-12-04', 'h-flip-1', 'read', 'brand', 'Yamaha', 2,
        'Yamaha unless you want the look', '[{"brand":"Squier","mentions":1,"words":["Squier"]}]', 'claude-sonnet-5-5', 'v3', '2026-12-04',
        'unsure', 'rules-a', 'fender/api_run/flip-1'),
       ('fender', 'api_run', 'old-flip', 'rv-u', 'chatgpt', '2026-11-01', 'h-old', 'read', 'brand', 'Fender', 9,
        'Fender named most', '[{"brand":"Fender","mentions":4,"words":["Fender"]}]', 'claude-sonnet-5-5', 'v3', '2026-11-01',
        'unsure', 'rules-a', null),
       ('fishingrods', 'api_run', 'rod-1', 'rv-q', 'chatgpt', '2026-12-05', 'h-rod-1', 'read', 'no_clear_pick', null, 3, null,
        '[{"brand":"Shimano","mentions":1,"words":["Shimano"]},{"brand":"Ugly Stik","mentions":1,"words":["Ugly Stik"]}]',
        'claude-sonnet-5-5', 'v3', '2026-12-05', 'unsure', 'rules-a', null);

-- The set, as the backend (the Toolbelt wrench connects with no signed-in user).
create temporary table fam as select '{"fender":["Fender","Squier","Jackson"],"fishingrods":["Shimano"]}'::jsonb as f;
grant select on fam to authenticated;
do $$
declare f jsonb := (select f from fam);
begin
  -- 25 + old + rod-1 = 27 flips; reused and branded are left out; rival ones name no family brand.
  if (select max(flip_total) from public.ai_answer_review_set(f, '2026-12-07 12:00+00')) <> 27 then
    raise exception 'flip total should be 27, got %', (select max(flip_total) from public.ai_answer_review_set(f, '2026-12-07 12:00+00'));
  end if;
  if (select count(*) from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where kind = 'flip') <> 20 then
    raise exception 'the flip list should be capped at 20';
  end if;
  if exists (select 1 from public.ai_answer_review_set(f, '2026-12-07 12:00+00', p_flip_cap => 50)
             where call_id like 'branded-%' or call_id = 'reused-1') then
    raise exception 'branded-consideration or reused readings are in the set';
  end if;
  if not exists (select 1 from public.ai_answer_review_set(f, '2026-12-07 12:00+00', p_flip_cap => 50) where call_id = 'old-flip' and kind = 'flip')
     or not exists (select 1 from public.ai_answer_review_set(f, '2026-12-07 12:00+00', p_flip_cap => 50) where call_id = 'rod-1' and kind = 'flip') then
    raise exception 'an older flip (backlog) or the third client''s flip is missing';
  end if;
  if (select family_named from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where call_id = 'flip-25') <> array['Squire'] then
    raise exception 'a family brand found through its words should be listed as named';
  end if;
  -- Sample: 20 of this week's unbranded readings not in the flip list (30 sure, 3 rival, 6 flips over the cap).
  if (select count(*) from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where kind = 'sample') <> 20 then
    raise exception 'the sample should hold 20';
  end if;
  if (select max(sample_pool) from public.ai_answer_review_set(f, '2026-12-07 12:00+00')) <> 39 then
    raise exception 'sample pool should be 39 (30 sure, 3 rival, 6 flips over the cap), got %',
      (select max(sample_pool) from public.ai_answer_review_set(f, '2026-12-07 12:00+00'));
  end if;
  if exists (select call_id from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where kind = 'sample'
             except select call_id from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where kind = 'sample') then
    raise exception 'the sample is not repeatable';
  end if;
  if (select array_agg(call_id order by call_id) from public.ai_answer_review_set(f, '2026-12-07 12:00+00', p_seed => 'other') where kind = 'sample')
     = (select array_agg(call_id order by call_id) from public.ai_answer_review_set(f, '2026-12-07 12:00+00') where kind = 'sample') then
    raise exception 'a different seed should draw a different sample';
  end if;
  -- Only this week's readings are sampled.
  if (select count(*) from public.ai_answer_review_set(f, '2026-12-20 12:00+00', p_flip_cap => 0) where kind = 'sample') <> 0 then
    raise exception 'readings from an earlier week were sampled';
  end if;
  -- Asking for other question types brings the branded readings in.
  if (select count(*) from public.ai_answer_review_set(f, '2026-12-07 12:00+00', p_flip_cap => 0, p_sample => 100,
                                                      p_question_types => array['branded_consideration'])) <> 5 then
    raise exception 'question types parameter not applied';
  end if;
  begin
    perform public.ai_answer_review_set('[]'::jsonb);
    raise exception 'families as a list was accepted';
  exception when raise_exception then
    if sqlerrm not like 'families must be%' then raise; end if;
  end;
end $$;

-- Importer validation: all or nothing, with every problem listed.
do $$
declare msg text;
begin
  begin
    perform public.ai_answer_reviews_import('{"sheet":"a12-answer-review","sheet_id":"t1","reviewer":"Expert","results":[
      {"call":"fender/api_run/flip-1","verdict":"wrong","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-1"}},
      {"call":"fender/api_run/flip-2","verdict":"right","correct":"Squier","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-2"}},
      {"call":"fender/api_run/flip-3","verdict":"wrong","correct":"yamaha","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-3"}},
      {"call":"fender/api_run/flip-4","verdict":"maybe","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-4"}},
      {"call":"fender/api_run/nope","verdict":"right","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"x"}},
      {"call":"fender/api_run/flip-5","verdict":"right","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"changed"}},
      {"call":"fender/api_run/flip-6","verdict":"right","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-6"}},
      {"call":"fender/api_run/flip-6","verdict":"right","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-6"}}]}'::jsonb);
    raise exception 'an invalid paste was accepted';
  exception when raise_exception then
    msg := sqlerrm;
    if msg not like 'Nothing saved.%' or msg not like '%needs the correct brand%' or msg not like '%"right" takes no correction%'
       or msg not like '%correction is the reader''s own call%' or msg not like '%verdict must be%' or msg not like '%no reading for%'
       or msg not like '%answer text changed%' or msg not like '%appears twice%' then
      raise exception 'importer errors incomplete: %', msg;
    end if;
  end;
  if (select count(*) from command.ai_answer_reviews) <> 0 then raise exception 'a refused paste saved rows'; end if;
  begin
    perform public.ai_answer_reviews_import('{"sheet":"something-else","results":[]}'::jsonb);
    raise exception 'a non-sheet payload was accepted';
  exception when raise_exception then
    if sqlerrm not like 'This is not an A-12 check sheet%' then raise; end if;
  end;
end $$;

-- A valid paste saves once; pasting it again saves nothing new.
create temporary table good as select '{"sheet":"a12-answer-review","sheet_id":"2026-W50-t","reviewer":"Expert","reviewed_at":"2026-12-07T15:00:00Z","results":[
  {"call":"fender/api_run/flip-1","verdict":"wrong","correct":"Squier","note":"bottom line says Squier","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-1"}},
  {"call":"fender/api_run/flip-2","verdict":"right","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-2"}},
  {"call":"fender/api_run/flip-3","verdict":"wrong","correct":"No clear pick","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-3"}},
  {"call":"fender/api_run/flip-4","verdict":"unsure","note":"could go either way","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-flip-4"}}]}'::jsonb as p;
do $$ begin
  if (select count(*) from public.ai_answer_reviews_import((select p from good)) where outcome = 'saved') <> 4 then
    raise exception 'a valid paste should save 4';
  end if;
  if (select count(*) from public.ai_answer_reviews_import((select p from good)) where outcome = 'already saved') <> 4
     or (select count(*) from command.ai_answer_reviews) <> 4 then
    raise exception 'pasting the same sheet twice should save once';
  end if;
  if (select expected_pick || '/' || coalesce(expected_brand, '-') from command.ai_answer_reviews where call_id = 'flip-1') <> 'brand/Squier'
     or (select expected_pick || '/' || coalesce(expected_brand, '-') from command.ai_answer_reviews where call_id = 'flip-2') <> 'brand/Yamaha'
     or (select expected_pick || '/' || coalesce(expected_brand, '-') from command.ai_answer_reviews where call_id = 'flip-3') <> 'no_clear_pick/-'
     or (select expected_pick from command.ai_answer_reviews where call_id = 'flip-4') is not null
     or (select rules_version from command.ai_answer_reviews where call_id = 'flip-4') <> 'rules-a' then
    raise exception 'reviews stored wrongly';
  end if;
  -- Reviewed answers leave the set.
  if exists (select 1 from public.ai_answer_review_set((select f from fam), '2026-12-07 12:00+00', p_flip_cap => 50)
             where call_id in ('flip-1', 'flip-2', 'flip-3', 'flip-4')) then
    raise exception 'reviewed answers are still in the set';
  end if;
  if (select max(flip_total) from public.ai_answer_review_set((select f from fam), '2026-12-07 12:00+00')) <> 23 then
    raise exception 'flip total should drop to 23 after 4 reviews';
  end if;
end $$;

-- The expert's call replaces the reader's for staff and the client's own members (and for a reading reused
-- from the reviewed one); "unsure" changes nothing; a changed answer drops the override.
update command.ai_answer_readings set answer_hash = 'h-flip-2-new' where call_id = 'flip-2';
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select pick_source || '/' || pick || '/' || coalesce(recommended_brand, '-') || '/' || reader_brand
      from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'flip-1') <> 'expert/brand/Squier/Yamaha' then
    raise exception 'the wrong verdict should replace the reader''s call';
  end if;
  if (select pick_source || '/' || pick from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'reused-1')
     <> 'expert/brand' or (select recommended_brand from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'reused-1') <> 'Squier' then
    raise exception 'a reading reused from the reviewed one should follow the review';
  end if;
  if (select pick || '/' || pick_source from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'flip-3') <> 'no_clear_pick/expert'
     or (select pick_source from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'flip-4') <> 'reader'
     or (select pick_source from public.ai_answer_readings_reviewed('fender', '2026-11-01', '2026-12-31') where call_id = 'flip-2') <> 'reader' then
    raise exception 'no clear pick, unsure or changed-answer reviews applied wrongly';
  end if;
  if (select count(*) from public.ai_answer_readings_reviewed('fishingrods', '2026-11-01', '2026-12-31')) <> 0 then
    raise exception 'a fender lead reads another client''s readings';
  end if;
  -- A client member cannot build the sheet, import, or read the reviews table.
  begin
    perform public.ai_answer_review_set('{}'::jsonb);
    raise exception 'a client member built the sheet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ai_answer_reviews_import((select p from good));
    raise exception 'a client member imported reviews';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from command.ai_answer_reviews;
    raise exception 'a client member read the reviews table';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- Staff can build the sheet through the same function.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.ai_answer_review_set((select f from fam), '2026-12-07 12:00+00') where kind = 'flip') <> 20 then
    raise exception 'staff should build the sheet';
  end if;
end $$;
reset role;
reset session authorization;

-- anon executes nothing; signed-in users have no direct grant on the table; the helper is internal.
do $$ begin
  if has_function_privilege('anon', 'public.ai_answer_review_set(jsonb,timestamptz,integer,integer,integer,text,text[])', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_reviews_import(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_readings_reviewed(text,timestamptz,timestamptz)', 'execute')
     or has_table_privilege('anon', 'command.ai_answer_reviews', 'select')
     or has_table_privilege('authenticated', 'command.ai_answer_reviews', 'select') then
    raise exception 'expert reviews are open to anon or signed-in users directly';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'command.ai_answer_reviews'::regclass) then
    raise exception 'RLS is off on command.ai_answer_reviews';
  end if;
end $$;

rollback;
