-- Core migration Phase 3c (20261208182114): after the first copy, rows added to the legacy tables are copied
-- by the catch-up chunks, and nothing is copied twice: a second catch-up adds nothing. An AI answer added to an
-- audit run copied earlier joins that run's engine run, a late citation is filled in, and the run's status is
-- refreshed. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into command.fmic_electric_catalog (asin, title) values ('BTESTF0003', 'test fender listing');
insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTF0003' from core.tenant where client_key = 'fender';

create function pg_temp.run_queue() returns void language plpgsql as $$
declare r text; n int := 0;
begin
  loop
    r := migration.run_backfill_chunk();
    n := n + 1;
    exit when r = 'idle' or n > 200;
  end loop;
  if r <> 'idle' then raise exception 'queue did not finish: %', r; end if;
  if exists (select 1 from migration.backfill_queue where status <> 'done') then
    raise exception 'chunks not done: %', (select string_agg(fn || ' ' || client_key || ': ' || error, '; ')
      from migration.backfill_queue where status <> 'done');
  end if;
end $$;

-- ----- First copy -----
insert into command.fmic_keepa_daily (asin, day, sales_rank_close, buybox_price_close)
values ('BTESTF0003', '2027-03-01', 10, 100);
insert into command.retail_price_observations (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, url, source)
values ('BTESTF0003', 'walmart', 'walmart.com', '2027-03-01 10:00+00', 'cu-1', 'test', 'priced', 9900, 'https://w', 'test');
insert into command.fmic_retail_buybox_map_history (entity_key, row_hash, op, row_data, updated_at)
values ('BTESTF0003', 'b1', 'SEED', '{"buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER03","offer_price":100}', '2027-03-01 00:00+00');
insert into command.fmic_listing_content_history (entity_key, row_hash, op, row_data, updated_at)
values ('BTESTF0003', 'c1', 'INSERT', '{"title":"T1","image_count":3}', '2027-03-01 00:00+00');
insert into command.fmic_spec_readiness (id, asin, amazon_completeness_pct, amazon_checked, checked_at, batch_run_id)
values ('cu-sr1', 'BTESTF0003', 50, true, '2027-03-01 00:00+00', 'cu-b1');
insert into command.fmic_spec_findability_attempt (attempt_key, asin, findability_state, matched_identifiers,
  conflicting_identifiers, match_confidence, collector_version, attempt_at, jsonld_status)
values ('cu-fa1', 'BTESTF0003', 'completed_not_found', '[]', '[]', 'low', 't', '2027-03-01 00:00+00', 'absent');
insert into command.fmic_audit_runs (id, started_at, status, run_kind)
values ('00000000-0000-0000-0000-00000000c001', '2027-03-01 00:00+00', 'running', 'test');
insert into command.fmic_ai_simulations (id, audit_run_id, sim_id, category, prompt, fender_win_rate, winner,
  hallucination_flag, created_at, updated_at, engine, model, repeat_no, prompt_key, outcome, attempt_no)
values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', 1, 'test', 'q', 100,
        'Fender/Squier', false, '2027-03-01 00:10+00', '2027-03-01 00:10+00', 'chatgpt', 'gpt-x', 1, 'pnone', 'fender_win', 1);

select pg_temp.run_queue();

-- ----- Legacy rows added after the first copy -----
insert into command.fmic_keepa_daily (asin, day, sales_rank_close, buybox_price_close)
values ('BTESTF0003', '2027-03-02', 11, 101);
insert into command.retail_price_observations (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, url, source)
values ('BTESTF0003', 'walmart', 'walmart.com', '2027-03-02 10:00+00', 'cu-2', 'test', 'priced', 9800, 'https://w', 'test');
insert into command.fmic_retail_buybox_map_history (entity_key, row_hash, op, row_data, updated_at) values
  ('BTESTF0003', 'b2', 'UPDATE', '{"buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER03","offer_price":100,"mf_price":9}', '2027-03-02 00:00+00'),
  ('BTESTF0003', 'b3', 'UPDATE', '{"buybox_status":"Amazon 1P","buybox_winner":"ATVPDKIKX0DER","offer_price":99}', '2027-03-03 00:00+00');
insert into command.fmic_listing_content_history (entity_key, row_hash, op, row_data, updated_at) values
  ('BTESTF0003', 'c2', 'UPDATE', '{"title":"T1","image_count":3,"checked_at":"x"}', '2027-03-02 00:00+00'),
  ('BTESTF0003', 'c3', 'UPDATE', '{"title":"T2","image_count":3}', '2027-03-03 00:00+00');
insert into command.fmic_spec_readiness (id, asin, amazon_completeness_pct, amazon_checked, checked_at, batch_run_id)
values ('cu-sr2', 'BTESTF0003', 60, true, '2027-03-02 00:00+00', 'cu-b2');
insert into command.fmic_spec_findability_attempt (attempt_key, asin, findability_state, matched_identifiers,
  conflicting_identifiers, match_confidence, collector_version, attempt_at, jsonld_status)
values ('cu-fa2', 'BTESTF0003', 'exact_official_product', '[]', '[]', 'high', 't', '2027-03-02 00:00+00', 'present');
update command.fmic_audit_runs set status = 'completed', completed_at = '2027-03-01 02:00+00', answered_calls = 2
where id = '00000000-0000-0000-0000-00000000c001';
insert into command.fmic_ai_simulations (id, audit_run_id, sim_id, category, prompt, fender_win_rate, winner,
  hallucination_flag, created_at, updated_at, engine, model, repeat_no, prompt_key, outcome, attempt_no)
values ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', 2, 'test', 'q', 0,
        'Yamaha', false, '2027-03-01 00:20+00', '2027-03-01 00:20+00', 'chatgpt', 'gpt-x', 2, 'pnone', 'competitor_win', 1);
insert into command.fmic_ai_citations (simulation_id, audit_run_id, position, url, domain) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', 1, 'https://a', 'a.com'),  -- late, for the old answer
  ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', 1, 'https://b', 'b.com');

-- ----- Catch-up, twice -----
update migration.backfill_queue set status = 'pending' where phase = '3c';
select pg_temp.run_queue();
update migration.backfill_queue set status = 'pending' where phase = '3c';
select pg_temp.run_queue();

do $$
declare l uuid := (select id from core.listing where external_id = 'BTESTF0003');
        rr uuid := (select new_id from migration.crosswalk where legacy_table = 'fmic_audit_runs'
                    and legacy_pk = '00000000-0000-0000-0000-00000000c001');
begin
  if (select count(*) from core.rank_rating_observation where listing_id = l) <> 2 then
    raise exception 'Keepa: expected 2 days, got %', (select count(*) from core.rank_rating_observation where listing_id = l);
  end if;
  if (select count(*) from core.price_observation where listing_id = l and channel = 'buybox') <> 2 then
    raise exception 'Keepa Buy Box prices copied twice or missing';
  end if;
  if (select string_agg(price_cents::text, ',' order by observed_at) from core.price_observation
      where listing_id = l and channel = 'walmart') <> '9900,9800' then
    raise exception 'retailer checks: %', (select string_agg(price_cents::text, ',' order by observed_at)
      from core.price_observation where listing_id = l and channel = 'walmart');
  end if;
  if (select count(*) from core.offer_observation where listing_id = l) <> 2 then
    raise exception 'Buy Box: expected 2 offer rows (b2 changed only Musician''s Friend), got %',
      (select count(*) from core.offer_observation where listing_id = l);
  end if;
  if (select string_agg(title, ',' order by observed_at) from core.content_snapshot where listing_id = l) <> 'T1,T2' then
    raise exception 'content: %', (select string_agg(title, ',' order by observed_at) from core.content_snapshot where listing_id = l);
  end if;
  if (select count(*) from core.spec_observation where listing_id = l and surface = 'amazon') <> 2
     or (select count(*) from core.spec_observation where listing_id = l and surface = 'web_page') <> 2 then
    raise exception 'spec rows copied twice or missing';
  end if;
  if (select status from core.reading_run where id = rr) <> 'completed' then
    raise exception 'audit run status not refreshed';
  end if;
  if (select count(*) from core.llm_run where reading_run_id = rr) <> 1 then
    raise exception 'expected the new answer to join the existing engine run';
  end if;
  if (select count(*) from core.llm_answer a join core.llm_run r on r.id = a.llm_run_id where r.reading_run_id = rr) <> 2 then
    raise exception 'AI answers copied twice or missing';
  end if;
  if (select count(*) from core.llm_citation c join core.llm_answer a on a.id = c.answer_id
      join core.llm_run r on r.id = a.llm_run_id where r.reading_run_id = rr) <> 2 then
    raise exception 'citations: expected the late citation and the new one';
  end if;
end $$;

rollback;
