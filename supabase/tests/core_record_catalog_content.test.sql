-- Core migration Phase 4 (20261208194718): core.record_catalog_content adds a core.listing (and crosswalk row)
-- for a new catalog ASIN, refreshes a changed listing and leaves an unchanged one alone, and adds a
-- content_snapshot only when the content hash changes (volatile Keepa fields and the history trigger's ignored
-- columns do not count), with the same hash the history trigger and the Phase 3 copy use. Only service_role may
-- call it. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into ledlenser.catalog (asin, title, brand) values ('BTESTL0007', 'Ledlenser H7R Core', 'Ledlenser');
insert into ledlenser.listing_content (asin, title, image_count, checked_at, collector_version) values ('BTESTL0007', 'Ledlenser H7R Core', 5, now(), 'test');

do $$
declare r record; l uuid;
  cat jsonb := (select jsonb_agg(to_jsonb(c)) from ledlenser.catalog c where asin = 'BTESTL0007');
  con jsonb := (select jsonb_agg(to_jsonb(c)) from ledlenser.listing_content c where asin = 'BTESTL0007');
begin
  select * into r from core.record_catalog_content('ledlenser', 'test_cat:run1', cat, con || '[{"asin":"BNOTINCORE","title":"x"}]');
  if (r.new_listings, r.snapshots, r.unchanged, r.unlisted) <> (1, 1, 0, 1) then raise exception 'run 1: %', r; end if;
  l := (select id from core.listing where external_id = 'BTESTL0007');
  if not exists (select 1 from migration.crosswalk where legacy_table = 'catalog' and legacy_pk = 'BTESTL0007' and new_id = l) then
    raise exception 'no crosswalk row for the new listing';
  end if;
  -- The snapshot hash equals the one the Phase 3 copy computes from the history row.
  if (select content_hash from core.content_snapshot where listing_id = l) <>
     (select md5((h.row_data - array['new_oos_pct_90', 'amazon_oos_pct_90', 'amazon_oos_count_30', 'amazon_oos_count_90',
        'last_price_change_at', 'last_rating_update_at', 'suggested_lower_price', 'competitive_price_threshold',
        'referral_fee_pct', 'fba_pick_pack_fee', 'sales_rank_reference', 'availability_amazon_delay', 'has_reviews',
        'rating_state', 'tracking_since', 'source', 'checked_at', 'raw_payload_ref', 'keepa_last_update'])::text)
      from ledlenser.listing_content_history h where h.entity_key = 'BTESTL0007' order by h.updated_at desc limit 1) then
    raise exception 'content hash differs from the history hash';
  end if;

  -- Same rows again: nothing new.
  select * into r from core.record_catalog_content('ledlenser', 'test_cat:run2', cat, con);
  if (r.new_listings, r.refreshed_listings, r.snapshots, r.unchanged) <> (0, 0, 0, 1) then raise exception 'run 2: %', r; end if;

  -- Only a volatile field and a bookkeeping column change: still unchanged.
  update ledlenser.listing_content set amazon_oos_pct_90 = 12, checked_at = now() + interval '1 hour' where asin = 'BTESTL0007';
  con := (select jsonb_agg(to_jsonb(c)) from ledlenser.listing_content c where asin = 'BTESTL0007');
  select * into r from core.record_catalog_content('ledlenser', 'test_cat:run3', null, con);
  if (r.snapshots, r.unchanged) <> (0, 1) then raise exception 'run 3: %', r; end if;

  -- Title changes in the catalog and the content: listing refreshed, new snapshot.
  update ledlenser.catalog set title = 'Ledlenser H7R Core Headlamp' where asin = 'BTESTL0007';
  update ledlenser.listing_content set title = 'Ledlenser H7R Core Headlamp' where asin = 'BTESTL0007';
  cat := (select jsonb_agg(to_jsonb(c)) from ledlenser.catalog c where asin = 'BTESTL0007');
  con := (select jsonb_agg(to_jsonb(c)) from ledlenser.listing_content c where asin = 'BTESTL0007');
  select * into r from core.record_catalog_content('ledlenser', 'test_cat:run4', cat, con);
  if (r.refreshed_listings, r.snapshots) <> (1, 1) then raise exception 'run 4: %', r; end if;
  if (select title from core.listing where id = l) <> 'Ledlenser H7R Core Headlamp' then raise exception 'title not refreshed'; end if;
  if (select count(*) from core.content_snapshot where listing_id = l) <> 2 then raise exception 'expected 2 snapshots'; end if;
  if exists (select 1 from core.content_snapshot_default) then raise exception 'rows landed in a default partition'; end if;

  -- 20261209155410: the catalog-harvest fields of the catalog row are stored (current price in cents, rank,
  -- monthly sold, extracted_at, Buy Box seller) and follow the catalog.
  perform set_config('timezone', 'UTC', true);
  update ledlenser.catalog set current_price = 39.95, sales_rank = 1234, monthly_sold = 50, buybox_seller = 'ATESTCATSELLER',
         extracted_at = '2026-12-09 08:00+00' where asin = 'BTESTL0007';
  cat := (select jsonb_agg(to_jsonb(c)) from ledlenser.catalog c where asin = 'BTESTL0007');
  perform core.record_catalog_content('ledlenser', 'test_cat:run5', cat, null);
  if (select (current_price_cents, sales_rank, monthly_sold, buybox_seller_key, extracted_at)::text
      from core.listing_catalog_state where listing_id = l) <> '(3995,1234,50,ATESTCATSELLER,"2026-12-09 08:00:00+00")' then
    raise exception 'catalog state wrong: %', (select to_jsonb(c) from core.listing_catalog_state c where listing_id = l);
  end if;
  update ledlenser.catalog set current_price = null where asin = 'BTESTL0007';
  cat := (select jsonb_agg(to_jsonb(c)) from ledlenser.catalog c where asin = 'BTESTL0007');
  perform core.record_catalog_content('ledlenser', 'test_cat:run6', cat, null);
  if (select current_price_cents from core.listing_catalog_state where listing_id = l) is not null then
    raise exception 'delisted price must be null';
  end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_catalog_content('ledlenser', 'x', '[]', '[]');
  raise exception 'authenticated could call record_catalog_content';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
