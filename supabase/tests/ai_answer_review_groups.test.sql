-- A-14 group decisions (20261208211332, 20261208211600): unsure readings fall into named groups; the sheet
-- shows one row per group (counts, a representative answer, examples) and single rows for small groups,
-- capped; a group decision becomes a versioned rule that settles every unsure reading in the group (now
-- and later), records which readings it changed, and saves the representative's review; an individual
-- review wins over a rule; a reader-rule proposal changes nothing; retiring a rule undoes it; the win /
-- loss function reads the settled call; access is staff or backend only (members read only their own
-- client's settled readings), anon nothing.
\set ON_ERROR_STOP 1

begin;

insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type)
values ('fender', 'gq-u', 'Best made-up guitar under $900', 'things', 'unbranded_discovery'),
       ('fender', 'gq-u2', 'Best made-up amp under $500', 'things', 'unbranded_discovery'),
       ('fender', 'gq-b', 'Is a made-up Fender thing worth it', 'things', 'branded_consideration')
on conflict do nothing;
delete from command.ai_answer_group_rule_hits;
delete from command.ai_answer_group_rules;
-- The fixture fills every command table with a made-up row; keep only the real g1 groups.
delete from command.ai_answer_unsure_groups where groups_version <> 'g1';
delete from command.ai_answer_reviews;
delete from command.ai_answer_readings;
delete from command.client_brand_family where client_key = 'fender';
insert into command.client_brand_family (client_key, brand, added_by)
values ('fender', 'Fender', 'test'), ('fender', 'Squier', 'test');

-- 12 rule-9 readings (6 name Fender most: wins), 8 "label vs closing" brand picks (Yamaha, Squier named),
-- 3 hedged picks (small group), 2 branded-consideration rule-9 readings (out of scope), 1 sure reading.
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash, status,
  pick, recommended_brand, pick_rule, pick_quote, brands_named, model, reader_version, read_at, certainty, certainty_reason, rules_version)
select 'fender', 'api_run', 'count-' || g, case when g % 2 = 0 then 'gq-u' else 'gq-u2' end, 'gemini_api',
       '2026-12-05'::timestamptz + g * interval '1 minute', 'h-count-' || g, 'read',
       'brand', case when g <= 6 then 'Fender' else 'Yamaha' end, 9, null,
       '[{"brand":"Fender","mentions":4,"words":["Fender"]},{"brand":"Yamaha","mentions":1,"words":["Yamaha"]}]'::jsonb,
       'claude-sonnet-5-5', 'v4', '2026-12-05'::timestamptz, 'unsure', 'rule 9 (counting: X 4, next 1) overrode the model''s no clear pick (rule 3)', 'rules-a'
from generate_series(1, 12) g
union all
select 'fender', 'api_run', 'close-' || g, 'gq-u', 'chatgpt', '2026-12-06'::timestamptz + g * interval '1 minute', 'h-close-' || g, 'read',
       'brand', 'Yamaha', 1, 'Best overall: Yamaha', '[{"brand":"Yamaha","mentions":2,"words":["Yamaha"]},{"brand":"Squier","mentions":1,"words":["Squier"]}]',
       'claude-sonnet-5-5', 'v4', '2026-12-06', 'unsure', 'Best overall is Yamaha, but the bottom line splits with Squier.', 'rules-a'
from generate_series(1, 8) g
union all
select 'fender', 'history_run', 'hedge-' || g, 'gq-u', 'claude', '2026-12-04', 'h-hedge-' || g, 'read',
       'brand', 'Fender', 1, 'I''d probably get the Fender', '[{"brand":"Fender","mentions":2,"words":["Fender"]},{"brand":"PRS","mentions":1,"words":["PRS"]}]',
       'claude-sonnet-5-5', 'v4', '2026-12-04', 'unsure', 'Pick is hedged with probably.', 'rules-a'
from generate_series(1, 3) g
union all
select 'fender', 'history_run', 'branded-' || g, 'gq-b', 'claude', '2026-12-04', 'h-branded-' || g, 'read',
       'brand', 'Fender', 9, null, '[{"brand":"Fender","mentions":3,"words":["Fender"]}]',
       'claude-sonnet-5-5', 'v4', '2026-12-04', 'unsure', 'rule 9 (only brand named: Fender) overrode', 'rules-a'
from generate_series(1, 2) g
union all
select 'fender', 'api_run', 'sure-1', 'gq-u', 'chatgpt', '2026-12-05', 'h-sure-1', 'read', 'brand', 'Yamaha', 1, 'Buy the Yamaha',
       '[{"brand":"Yamaha","mentions":2,"words":["Yamaha"]}]', 'claude-haiku-5-5', 'v4', '2026-12-05', 'sure', null, 'rules-a';

create temporary table fam as select '{"fender":["Fender","Squier"]}'::jsonb as f;
grant select on fam to authenticated;

-- Grouping and the sheet's rows.
do $$
declare f jsonb := (select f from fam);
begin
  if command.ai_answer_unsure_group('g1', 'brand', 9::smallint, 'anything') <> 'named_most'
     or command.ai_answer_unsure_group('g1', 'brand', 1::smallint, 'Best overall is X, but the bottom line splits') <> 'label_vs_closing'
     or command.ai_answer_unsure_group('g1', 'brand', 1::smallint, 'I''d probably pick X') <> 'hedged'
     or command.ai_answer_unsure_group('g1', 'brand', 1::smallint, 'Several best-for picks') <> 'several_best_for'
     or command.ai_answer_unsure_group('g1', 'no_clear_pick', 3::smallint, 'X is listed first') <> 'no_pick_one_leads'
     or command.ai_answer_unsure_group('g1', 'no_clear_pick', 3::smallint, null) <> 'no_pick_other' then
    raise exception 'readings fall into the wrong groups';
  end if;
  -- Groups with at least 5 flips: named_most (12), label_vs_closing (8). hedged (3) shows as single rows.
  if (select count(*) from public.ai_answer_group_set(f, '2026-12-07 12:00+00') where kind = 'group') <> 2
     or (select count(*) from public.ai_answer_group_set(f, '2026-12-07 12:00+00') where kind = 'single') <> 3 then
    raise exception 'expected 2 group rows and 3 single rows';
  end if;
  if (select n_unsure || '/' || n_flip from public.ai_answer_group_set(f, '2026-12-07 12:00+00') where group_key = 'named_most') <> '12/12' then
    raise exception 'named_most should hold 12 (branded-consideration left out)';
  end if;
  if (select by_client->'fender'->>'win' || '/' || (by_client->'fender'->>'rival')
      from public.ai_answer_group_set(f, '2026-12-07 12:00+00') where group_key = 'named_most') <> '6/6' then
    raise exception 'named_most should split 6 wins and 6 rival picks';
  end if;
  if (select jsonb_array_length(examples) from public.ai_answer_group_set(f, '2026-12-07 12:00+00') where group_key = 'named_most') <> 2 then
    raise exception 'examples should be one per question (2 questions)';
  end if;
  if (select group_key from public.ai_answer_group_set(f, '2026-12-07 12:00+00') limit 1) <> 'named_most' then
    raise exception 'the largest group should come first';
  end if;
  -- The cap counts rows: cap 3 = 2 groups and 1 single.
  if (select count(*) from public.ai_answer_group_set(f, '2026-12-07 12:00+00', p_cap => 3)) <> 3
     or (select count(*) from public.ai_answer_group_set(f, '2026-12-07 12:00+00', p_cap => 1)) <> 1 then
    raise exception 'the cap should limit rows';
  end if;
  if (select max(flip_total) from public.ai_answer_group_set(f, '2026-12-07 12:00+00')) <> 23 then
    raise exception 'flip total should be 23';
  end if;
end $$;

-- Validation: all or nothing.
do $$
declare msg text;
begin
  begin
    perform public.ai_answer_group_decisions_import('{"sheet":"a12-answer-review","sheet_id":"t1","reviewer":"Expert","groups":[
      {"group":"nope","gv":"g1","decision":"reader_stands","rule":"x x x"},
      {"group":"named_most","gv":"g1","decision":"maybe","rule":"x x x"},
      {"group":"hedged","gv":"g1","decision":"reader_rule","rule":""},
      {"group":"label_vs_closing","gv":"g1","decision":"no_clear_pick","rule":"ok rule","types":["fact_check"]}]}'::jsonb);
    raise exception 'an invalid paste was accepted';
  exception when raise_exception then
    msg := sqlerrm;
    if msg not like 'Nothing saved.%' or msg not like '%no group nope%' or msg not like '%decision must be%'
       or msg not like '%needs a sentence%' or msg not like '%unknown question type%' then
      raise exception 'group importer errors incomplete: %', msg;
    end if;
  end;
  if (select count(*) from command.ai_answer_group_rules) <> 0 then raise exception 'a refused paste saved rules'; end if;
end $$;

-- One decision settles the whole group, and saves the representative's review.
create temporary table dec1 as select '{"sheet":"a12-answer-review","sheet_id":"2026-W50-g","reviewer":"Expert","reviewed_at":"2026-12-08T15:00:00Z","groups":[
  {"group":"named_most","gv":"g1","decision":"no_clear_pick","rule":"Naming one brand most is not a pick.","n":12,
   "example":{"call":"fender/api_run/count-12","shown":{"pick":"brand","brand":"Yamaha","rv":"rules-a","h":"h-count-12"}}},
  {"group":"label_vs_closing","gv":"g1","decision":"reader_rule","rule":"When the label and the closing disagree, the closing wins.","n":8}]}'::jsonb as p;
do $$ begin
  if (select settled from public.ai_answer_group_decisions_import((select p from dec1)) where group_key = 'named_most') <> 12 then
    raise exception 'the named_most decision should settle 12';
  end if;
  if (select count(*) from public.ai_answer_group_decisions_import((select p from dec1)) where outcome = 'already saved') <> 2
     or (select count(*) from command.ai_answer_group_rules) <> 2 then
    raise exception 'pasting the same sheet twice should save once';
  end if;
  if (select status from command.ai_answer_group_rules where group_key = 'label_vs_closing') <> 'proposed'
     or exists (select 1 from command.ai_answer_group_rule_hits h join command.ai_answer_group_rules g on g.id = h.rule_id
                where g.group_key = 'label_vs_closing') then
    raise exception 'a reader-rule proposal must change nothing';
  end if;
  if (select count(*) from command.ai_answer_group_rule_hits) <> 12
     or exists (select 1 from command.ai_answer_group_rule_hits where settled_pick <> 'no_clear_pick' or settled_brand is not null) then
    raise exception 'the audit trail should list 12 readings turned to no clear pick';
  end if;
  if (select verdict || '/' || expected_pick from command.ai_answer_reviews where call_id = 'count-12') <> 'wrong/no_clear_pick' then
    raise exception 'the representative''s review should be saved as wrong / no clear pick';
  end if;
  -- Settled and proposed groups leave the sheet; hedged singles remain.
  if exists (select 1 from public.ai_answer_group_set((select f from fam), '2026-12-07 12:00+00')
             where group_key in ('named_most', 'label_vs_closing')) then
    raise exception 'decided groups are still on the sheet';
  end if;
end $$;

-- A later reading in the group is settled too, and recorded at the next refresh; an individual review
-- wins over the rule; branded consideration stays the reader's.
insert into command.ai_answer_readings (client_key, call_source, call_id, prompt_key, engine, called_at, answer_hash, status,
  pick, recommended_brand, pick_rule, brands_named, model, reader_version, read_at, certainty, certainty_reason, rules_version)
values ('fender', 'api_run', 'count-late', 'gq-u', 'gemini_api', '2026-12-09', 'h-late', 'read', 'brand', 'Fender', 9,
        '[{"brand":"Fender","mentions":4,"words":["Fender"]}]', 'claude-sonnet-5-5', 'v4', '2026-12-09', 'unsure', 'rule 9 (counting)', 'rules-a');
insert into command.ai_answer_reviews (client_key, call_source, call_id, sheet_id, reviewer, verdict, reader_pick, reader_brand,
  rules_version, answer_hash, expected_pick, expected_brand, reviewed_at)
values ('fender', 'api_run', 'count-1', 'one-by-one', 'Expert', 'right', 'brand', 'Fender', 'rules-a', 'h-count-1', 'brand', 'Fender', now());
do $$ begin
  if public.ai_answer_group_rule_hits_refresh() <> 1 then raise exception 'the later reading should be recorded'; end if;
end $$;

select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select pick_source || '/' || pick from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where call_id = 'count-late')
     <> 'group_rule/no_clear_pick' then
    raise exception 'a later reading in the group should be settled';
  end if;
  if (select pick_source || '/' || recommended_brand from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where call_id = 'count-1')
     <> 'expert/Fender' then
    raise exception 'an individual review should win over the group rule';
  end if;
  if (select pick_source from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where call_id = 'branded-1') <> 'reader'
     or (select pick_source from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where call_id = 'close-1') <> 'reader' then
    raise exception 'out-of-scope or proposed-rule readings should keep the reader''s call';
  end if;
  -- The win / loss function reads the settled call (20261208211600).
  if (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'count-2') <> 'no_clear_pick'
     or (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'count-1') <> 'win'
     or (select outcome from public.ai_answer_reading_outcomes('fender', '2026-11-01', '2026-12-31') where call_id = 'hedge-1') <> 'win' then
    raise exception 'outcomes should follow the settled call';
  end if;
  -- A client member cannot build the sheet, import, retire, or read the rule tables.
  begin
    perform public.ai_answer_group_set('{}'::jsonb);
    raise exception 'a client member built the group sheet';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ai_answer_group_decisions_import((select p from dec1));
    raise exception 'a client member imported group decisions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ai_answer_group_rule_retire(1, 'x', 'y');
    raise exception 'a client member retired a rule';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from command.ai_answer_group_rules;
    raise exception 'a client member read the rules table';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- A new decision on the same group retires the old one (version 2); retiring undoes it.
do $$
declare rid bigint;
begin
  perform public.ai_answer_group_decisions_import('{"sheet":"a12-answer-review","sheet_id":"2026-W51-g","reviewer":"Expert","groups":[
    {"group":"named_most","gv":"g1","decision":"reader_stands","rule":"The brand named most is the pick."}]}'::jsonb);
  if (select count(*) from command.ai_answer_group_rules where group_key = 'named_most' and status = 'retired') <> 1
     or (select rule_version from command.ai_answer_group_rules where group_key = 'named_most' and status = 'active') <> 2 then
    raise exception 'a new decision should retire the old one and be version 2';
  end if;
  if (select pick from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where call_id = 'count-2') <> 'brand' then
    raise exception 'reader_stands keeps the reader''s call';
  end if;
  rid := (select id from command.ai_answer_group_rules where group_key = 'named_most' and status = 'active');
  if (select readings_released from public.ai_answer_group_rule_retire(rid, 'Expert', 'test undo')) <> 11 then
    raise exception 'retiring should release 11 readings (count-1 and count-12 have their own reviews; count-late joined)';
  end if;
  if exists (select 1 from public.ai_answer_readings_settled('fender', '2026-11-01', '2026-12-31') where pick_source = 'group_rule') then
    raise exception 'a retired rule still applies';
  end if;
end $$;

-- anon executes nothing; signed-in users have no direct grant on the tables.
do $$ begin
  if has_function_privilege('anon', 'public.ai_answer_group_set(jsonb,timestamptz,integer,integer,text[],text)', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_group_decisions_import(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_readings_settled(text,timestamptz,timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.ai_answer_group_rule_retire(bigint,text,text)', 'execute')
     or has_function_privilege('authenticated', 'command.ai_answer_group_matches(text,timestamptz,timestamptz)', 'execute')
     or has_table_privilege('authenticated', 'command.ai_answer_group_rules', 'select')
     or has_table_privilege('authenticated', 'command.ai_answer_group_rule_hits', 'select') then
    raise exception 'group decisions are open to anon or signed-in users directly';
  end if;
end $$;

rollback;
