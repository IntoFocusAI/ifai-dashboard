-- Core migration Phase 4 (20261208195145): core.record_offers adds and refreshes sellers, adds an offer_observation
-- only when a listing's Featured Offer state changes (a change to another map column, such as a Walmart price, does
-- not count), adds an unknown winner as a seller, counts ASINs not in core, and keeps one reading_run per run.
-- Only service_role may call it. 20261209155410: MAP rules, the latest Featured Offer check and catalog-harvest
-- fields (five-argument form). Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTL0008' from core.tenant where client_key = 'ledlenser';

do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTL0008');
  m1 jsonb := '[{"asin":"BTESTL0008","buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER0008","offer_price":49.99,"featured_offer_withheld":false,"featured_offer_state":"offer","wmt_price":45},
                {"asin":"BNOTINCORE","buybox_status":"Amazon 1P"}]';
  m2 jsonb := '[{"asin":"BTESTL0008","buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER0008","offer_price":49.99,"featured_offer_withheld":false,"featured_offer_state":"offer","wmt_price":44}]';
  m3 jsonb := '[{"asin":"BTESTL0008","buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER0008","offer_price":47.5,"featured_offer_withheld":false,"featured_offer_state":"offer"}]';
  s1 jsonb := '[{"seller_id":"ATESTSELLER0009","seller_name":"Test Seller","is_amazon":false,"is_fba":true,"rating_pct":98,"rating_count":10}]';
  s2 jsonb := '[{"seller_id":"ATESTSELLER0009","seller_name":"Test Seller LLC","is_amazon":false,"is_fba":true,"rating_pct":98,"rating_count":12}]';
begin
  select * into r from core.record_offers('ledlenser', 'test_bb:run1', m1, s1);
  if (r.new_sellers, r.offer_changes, r.unchanged, r.unlisted) <> (1, 1, 0, 1) then raise exception 'run 1: %', r; end if;
  if not exists (select 1 from core.seller where seller_key = 'ATESTSELLER0008') then raise exception 'winner not added as a seller'; end if;
  if (select s.seller_key from core.offer_observation o join core.seller s on s.id = o.seller_id where o.listing_id = l) <> 'ATESTSELLER0008'
     or (select offer_price_cents from core.offer_observation where listing_id = l) <> 4999 then
    raise exception 'offer mapping';
  end if;
  -- Only the Walmart price changed: no new offer row. Seller renamed and re-rated: refreshed.
  select * into r from core.record_offers('ledlenser', 'test_bb:run2', m2, s2);
  if (r.new_sellers, r.refreshed_sellers, r.offer_changes, r.unchanged) <> (0, 1, 0, 1) then raise exception 'run 2: %', r; end if;
  if (select name || (attributes->>'rating_count') from core.seller where seller_key = 'ATESTSELLER0009') <> 'Test Seller LLC12' then
    raise exception 'seller not refreshed';
  end if;
  -- Offer price changed: a new offer row.
  perform pg_sleep(0.01);
  select * into r from core.record_offers('ledlenser', 'test_bb:run3', m3, null);
  if r.offer_changes <> 1 then raise exception 'run 3: %', r; end if;
  if (select count(*) from core.reading_run where legacy_run_key like 'ledlenser.retail_buybox_map:test_bb:%') <> 2 then
    raise exception 'expected a reading_run only for runs that wrote offers';
  end if;
  if exists (select 1 from core.offer_observation_default) then raise exception 'rows landed in a default partition'; end if;
end $$;

-- 20261209155410: MAP rules follow the map rows; the latest Featured Offer check is stored on every call; the
-- five-argument form stores the catalog-harvest fields of the catalog rows.
do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTL0008');
  v_src text := 'ledlenser.retail_buybox_map';
  base jsonb := '{"asin":"BTESTL0008","buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER0008","offer_price":47.5,"featured_offer_withheld":false,"featured_offer_state":"offer","channels":"AMZ","competitive_price_threshold_cents":4500,"featured_offer_source":"keepa","featured_offer_checked_at":"2026-12-09T10:00:00+00:00","featured_offer_attempted_at":"2026-12-09T10:00:00+00:00","model_name":"Lamp","updated_at":"2026-12-09T10:00:05+00:00"}';
  n_obs integer;
begin
  perform set_config('timezone', 'UTC', true);
  -- Every call in this transaction stamps the same now(); age the older reading so the latest one is unambiguous.
  update core.offer_observation set observed_at = observed_at - interval '1 hour' where listing_id = l and offer_price_cents = 4999;
  n_obs := (select count(*) from core.offer_observation where listing_id = l);
  -- First MAP: a rule opens; the check row is written; no offer change (fingerprint unchanged).
  select * into r from core.record_offers('ledlenser', 'test_bb:run4', jsonb_build_array(base || '{"map_price":59.99}'), null, null);
  if (r.map_rules_opened, r.map_rules_closed, r.offer_checks, r.offer_changes) <> (1, 0, 1, 0) then raise exception 'run 4: %', r; end if;
  if (select map_price from core.product_price_rule where listing_id = l and effective_to is null) <> 59.99 then
    raise exception 'MAP rule not opened';
  end if;
  if (select (featured_offer_attempted_at, competitive_price_threshold_cents, channels, model_name)::text
      from core.listing_offer_check where listing_id = l)
     <> '("2026-12-09 10:00:00+00",4500,AMZ,Lamp)' then
    raise exception 'check row wrong: %', (select to_jsonb(c) from core.listing_offer_check c where listing_id = l);
  end if;
  -- Same MAP, only check times and the threshold changed: no new rule, check row refreshed, no offer row.
  select * into r from core.record_offers('ledlenser', 'test_bb:run5',
    jsonb_build_array(base || '{"map_price":59.99,"competitive_price_threshold_cents":4400,"featured_offer_checked_at":"2026-12-09T11:00:00+00:00","featured_offer_attempted_at":"2026-12-09T11:00:00+00:00"}'), null, null);
  if (r.map_rules_opened, r.map_rules_closed, r.offer_checks, r.offer_changes) <> (0, 0, 1, 0) then raise exception 'run 5: %', r; end if;
  if (select competitive_price_threshold_cents from core.listing_offer_check where listing_id = l) <> 4400 then
    raise exception 'threshold not refreshed';
  end if;
  if (select count(*) from core.offer_observation where listing_id = l) <> n_obs then raise exception 'offer rows duplicated'; end if;
  -- A repeat of the same row changes nothing.
  select * into r from core.record_offers('ledlenser', 'test_bb:run5b',
    jsonb_build_array(base || '{"map_price":59.99,"competitive_price_threshold_cents":4400,"featured_offer_checked_at":"2026-12-09T11:00:00+00:00","featured_offer_attempted_at":"2026-12-09T11:00:00+00:00"}'), null, null);
  if (r.offer_checks, r.map_rules_opened) <> (0, 0) then raise exception 'run 5b: %', r; end if;
  -- MAP changed: the open rule closes yesterday and a new one opens today.
  select * into r from core.record_offers('ledlenser', 'test_bb:run6', jsonb_build_array(base || '{"map_price":64.99}'), null, null);
  if (r.map_rules_opened, r.map_rules_closed) <> (1, 1) then raise exception 'run 6: %', r; end if;
  if (select count(*) from core.product_price_rule where listing_id = l and effective_to is null) <> 1
     or (select map_price from core_read._listing_map where listing_id = l) <> 64.99
     or (select effective_to from core.product_price_rule where listing_id = l and map_price = 59.99) <> current_date - 1 then
    raise exception 'MAP change not recorded';
  end if;
  -- MAP cleared: the rule closes and no MAP is in force.
  select * into r from core.record_offers('ledlenser', 'test_bb:run7', jsonb_build_array(base || '{"map_price":null}'), null, null);
  if (r.map_rules_opened, r.map_rules_closed) <> (0, 1) then raise exception 'run 7: %', r; end if;
  if exists (select 1 from core_read._listing_map where listing_id = l) then raise exception 'cleared MAP still in force'; end if;
  -- A row without the map_price key leaves MAP rules alone.
  select * into r from core.record_offers('ledlenser', 'test_bb:run8', jsonb_build_array(base), null, null);
  if (r.map_rules_opened, r.map_rules_closed) <> (0, 0) then raise exception 'run 8: %', r; end if;

  -- Catalog rows (seller harvester): stored as the catalog holds them; a missing key keeps the stored value.
  select * into r from core.record_offers('ledlenser', 'test_bb:run9', null, null,
    '[{"asin":"BTESTL0008","current_price":47.5,"buybox_seller":"ATESTSELLER0009","buybox_is_fba":true,"offer_count_new":3,"buybox_checked_at":"2026-12-09T09:00:00+00:00","withheld_offer_seller_ids":["ATESTSELLER0009"],"withheld_offer_landed_cents":5100,"withheld_offer_checked_at":"2026-12-09T09:00:00+00:00"},{"asin":"BNOTINCORE","current_price":1}]');
  if r.catalog_states <> 1 then raise exception 'run 9: %', r; end if;
  select * into r from core.record_offers('ledlenser', 'test_bb:run10', null, null,
    '[{"asin":"BTESTL0008","buybox_seller":null,"offer_count_new":4}]');
  if (select (current_price_cents, buybox_seller_key, buybox_is_fba, offer_count_new, withheld_offer_seller_ids,
              withheld_offer_landed_cents)::text from core.listing_catalog_state where listing_id = l)
     <> '(4750,,t,4,{ATESTSELLER0009},5100)' then
    raise exception 'catalog state wrong: %', (select to_jsonb(c) from core.listing_catalog_state c where listing_id = l);
  end if;
  -- The four-argument form still works and never touches catalog state.
  select * into r from core.record_offers('ledlenser', 'test_bb:run11', null, '[]');
  if r.new_sellers <> 0 then raise exception 'run 11: %', r; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_offers('ledlenser', 'x', '[]', '[]');
  raise exception 'authenticated could call record_offers';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform core.record_offers('ledlenser', 'x', '[]', '[]', '[]');
  raise exception 'authenticated could call the five-argument record_offers';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
