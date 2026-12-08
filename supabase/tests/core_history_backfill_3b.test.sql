-- Core migration Phase 3b-3d (20261208165341): AI answers, listing content and spec checks are copied into
-- core with their checks passing: answers get the prompt revision in force and a matched winner brand,
-- citations and probe plans follow, content rows that changed only stock metrics are skipped, and each spec
-- readiness row gives an Amazon and a brand-site observation. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into command.fmic_electric_catalog (asin, title) values ('BTESTF0002', 'test fender listing');
insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTF0002' from core.tenant where client_key = 'fender';

-- A prompt with two revisions: rev 1 from 1 Oct, rev 2 from 1 Dec.
with p as (
  insert into core.prompt (tenant_id, prompt_key, current_rev)
  select id, 'ptest', 2 from core.tenant where client_key = 'fender'
  returning id, tenant_id
)
insert into core.prompt_revision (prompt_id, tenant_id, rev, prompt_text, edited_at)
select p.id, p.tenant_id, v.rev, 'best guitar?', v.at from p,
  (values (1, timestamptz '2026-10-01'), (2, timestamptz '2026-12-01')) v(rev, at);

insert into command.fmic_audit_runs (id, started_at, completed_at, status, run_kind)
values ('00000000-0000-0000-0000-00000000a001', '2026-11-10 00:00+00', '2026-11-10 01:00+00', 'completed', 'test');

insert into command.fmic_ai_simulations (id, audit_run_id, sim_id, category, prompt, fender_win_rate, winner,
  hallucination_flag, created_at, updated_at, answer_text, engine, model, repeat_no, prompt_key, outcome, attempt_no)
values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 1, 'test', 'best guitar?', 100,
   'Fender/Squier', false, '2026-11-10 00:10+00', '2026-11-10 00:10+00', 'A Fender.', 'chatgpt', 'gpt-x', 1, 'ptest', 'fender_win', 1),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a001', 2, 'test', 'best guitar?', 0,
   'Error', true, '2026-11-10 00:20+00', '2026-11-10 00:20+00', null, 'gemini', null, null, 'ptest', 'error', 1);

insert into command.fmic_ai_citations (simulation_id, audit_run_id, position, url, domain)
values ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 1, 'https://fender.com/x', 'fender.com'),
       ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 2, 'https://reddit.com/y', 'reddit.com');

insert into command.fmic_ai_probe_plan (audit_run_id, prompt_key, repeat_no, asin, spec_field)
values ('00000000-0000-0000-0000-00000000a001', 'ptest', 1, 'BTESTF0002', 'scale_length');

insert into command.fmic_listing_content_history (entity_key, row_hash, op, row_data, updated_at) values
  ('BTESTF0002', 'c1', 'INSERT', '{"title":"T1","bullets":["a","b"],"image_count":3,"new_oos_pct_90":0}', '2026-10-21 00:00+00'),
  ('BTESTF0002', 'c2', 'UPDATE', '{"title":"T1","bullets":["a","b"],"image_count":3,"new_oos_pct_90":5,"checked_at":"2026-11-02","raw_payload_ref":"r2"}', '2026-11-02 00:00+00'),
  ('BTESTF0002', 'c3', 'UPDATE', '{"title":"T2","bullets":["a","b"],"image_count":4,"new_oos_pct_90":5}', '2026-11-03 00:00+00');

insert into command.fmic_spec_readiness (id, asin, amazon_completeness_pct, amazon_checked, amazon_spec_values,
  amazon_missing_fields, fender_url, fender_found, fender_completeness_pct, fender_spec_values, checked_at, batch_run_id)
values ('sr1', 'BTESTF0002', 50, true, '{"color":"red"}', 'scale_length', 'https://fender.com/x', true, 100,
        '{"color":"red","scale_length":"25.5"}', '2026-11-05 00:00+00', 'b1'),
       ('sr2', 'BTESTF0002', 50, true, '{"color":"red"}', 'scale_length', null, false, null, null,
        '2026-11-06 00:00+00', 'b2');

insert into command.fmic_spec_findability_attempt (attempt_key, asin, findability_state, matched_identifiers,
  conflicting_identifiers, match_confidence, collector_version, attempt_at, resolved_url, jsonld_status)
values ('fa1', 'BTESTF0002', 'exact_official_product', '[]', '[]', 'high', 't', '2026-11-07 00:00+00',
        'https://fender.com/x', 'present');

do $$
declare r text; n int := 0;
begin
  loop
    r := migration.run_backfill_chunk();
    n := n + 1;
    exit when r = 'idle' or n > 200;
  end loop;
  if r <> 'idle' then raise exception 'queue did not finish: %', r; end if;
end $$;

do $$
declare bad text; l uuid := (select id from core.listing where external_id = 'BTESTF0002');
        a1 core.llm_answer; a2 core.llm_answer;
begin
  select string_agg(fn || ' ' || client_key || ' ' || coalesce(month::text, '') || ': ' || error, '; ') into bad
  from migration.backfill_queue where status <> 'done';
  if bad is not null then raise exception 'chunks not done: %', bad; end if;

  select * into a1 from core.llm_answer where detail->>'id' = '00000000-0000-0000-0000-00000000b001';
  select * into a2 from core.llm_answer where detail->>'id' = '00000000-0000-0000-0000-00000000b002';
  if a1.id is null or a2.id is null then raise exception 'answers not copied'; end if;
  if a1.outcome <> 'client_win' or a1.detail->>'outcome' is not null and a1.detail->>'outcome' <> 'fender_win' then
    raise exception 'outcome not mapped: %', a1.outcome;
  end if;
  if (select r.rev from core.prompt_revision r where r.id = a1.prompt_revision_id) <> 1 then
    raise exception 'answer of 10 Nov should use revision 1';
  end if;
  if (select b.name from core.competitor_brand b where b.id = a1.winner_brand_id) <> 'Fender' then
    raise exception 'Fender/Squier not matched to Fender';
  end if;
  if a2.winner_brand_id is not null or a2.detail->>'winner' <> 'Error' or not a2.wrong_spec_flag or a2.repeat_no <> 1 then
    raise exception 'error answer not copied as expected';
  end if;
  if (select count(distinct llm_run_id) from core.llm_answer where id in (a1.id, a2.id)) <> 2 then
    raise exception 'expected one engine run per engine';
  end if;
  if (select engine_model from core.llm_run where id = a1.llm_run_id) <> 'gpt-x' then
    raise exception 'engine model not copied';
  end if;
  if (select count(*) from core.llm_citation where answer_id = a1.id) <> 2 then
    raise exception 'citations not copied';
  end if;
  if (select count(*) from core.probe_plan where listing_id = l and probe_kind = 'spec') <> 1 then
    raise exception 'probe plan not copied';
  end if;
  if (select count(*) from migration.crosswalk where new_table = 'llm_answer' and new_id in (a1.id, a2.id)) <> 2 then
    raise exception 'answers not in the crosswalk';
  end if;

  -- Content: c2 changed only the out-of-stock metric and bookkeeping fields, so 2 snapshots.
  if (select string_agg(title || ':' || image_count, ',' order by observed_at) from core.content_snapshot
      where listing_id = l) <> 'T1:3,T2:4' then
    raise exception 'content snapshots not as expected: %', (select string_agg(title || ':' || image_count, ',' order by observed_at)
      from core.content_snapshot where listing_id = l);
  end if;
  if (select bullets from core.content_snapshot where listing_id = l order by observed_at limit 1) <> array['a', 'b'] then
    raise exception 'bullets not copied';
  end if;

  -- Specs: sr1 gives amazon + brand_site, sr2 (no brand page) amazon only; findability gives web_page.
  if (select string_agg(surface || ':' || completeness, ',' order by observed_at, surface) from core.spec_observation
      where listing_id = l) <> 'amazon:0.5000,brand_site:1.0000,amazon:0.5000,web_page:' and
     (select string_agg(surface || ':' || coalesce(completeness::text, ''), ',' order by observed_at, surface)
      from core.spec_observation where listing_id = l) <> 'amazon:0.5000,brand_site:1.0000,amazon:0.5000,web_page:' then
    raise exception 'spec observations not as expected: %', (select string_agg(surface || ':' || coalesce(completeness::text, ''), ',' order by observed_at, surface)
      from core.spec_observation where listing_id = l);
  end if;
  if (select fields_found from core.spec_observation where listing_id = l and surface = 'brand_site') @> array['scale_length'] is not true
     or (select page_url from core.spec_observation where listing_id = l and surface = 'brand_site') <> 'https://fender.com/x' then
    raise exception 'brand-site observation not as expected';
  end if;
  if not (select page_found from core.spec_observation where listing_id = l and surface = 'web_page') then
    raise exception 'findability page_found not set';
  end if;

  -- Running the AI chunk again copies nothing new (crosswalk).
  if (select core_count from migration.bf_ai('fender', null)) <> 0 then
    raise exception 'AI copy is not re-runnable';
  end if;
end $$;

rollback;
