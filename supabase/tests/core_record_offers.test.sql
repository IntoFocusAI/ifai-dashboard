-- Core migration Phase 4 (20261208195145): core.record_offers adds and refreshes sellers, adds an offer_observation
-- only when a listing's Featured Offer state changes (a change to another map column, such as a Walmart price, does
-- not count), adds an unknown winner as a seller, counts ASINs not in core, and keeps one reading_run per run.
-- Only service_role may call it. Rolled back at the end.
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

set local role authenticated;
do $$
begin
  perform core.record_offers('ledlenser', 'x', '[]', '[]');
  raise exception 'authenticated could call record_offers';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
