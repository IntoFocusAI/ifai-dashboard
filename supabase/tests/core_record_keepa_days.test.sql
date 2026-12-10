-- Core migration Phase 4 (20261208190250): core.record_keepa_days writes a collector run's Keepa rows to core
-- once, skips days unchanged since the latest reading, adds a new reading when a day changes (a price Keepa
-- stopped reporting included, 20261209155444), counts ASINs
-- that are not core listings, and keeps one reading_run per collector run. Only service_role may call it.
-- Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTL0004' from core.tenant where client_key = 'ledlenser';

do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTL0004');
  rows1 jsonb := '[{"asin":"BTESTL0004","day":"2027-04-01","sales_rank_close":10,"sales_rank_min":9,"buybox_price_close":20.5,"buybox_shipping_close":0,"new_price_close":19,"rating":4.5,"review_count":7,"amazon_in_stock":true},
                   {"asin":"BTESTL0004","day":"2027-04-02","sales_rank_close":11,"buybox_price_close":21},
                   {"asin":"BNOTINCORE","day":"2027-04-02","sales_rank_close":5}]';
  rows2 jsonb := '[{"asin":"BTESTL0004","day":"2027-04-02","sales_rank_close":11,"buybox_price_close":21},
                   {"asin":"BTESTL0004","day":"2027-04-03","sales_rank_close":12,"buybox_price_close":22}]';
  rows3 jsonb := '[{"asin":"BTESTL0004","day":"2027-04-03","sales_rank_close":13,"buybox_price_close":22},
                   {"asin":"BTESTL0004","day":"2027-04-02","sales_rank_close":11}]';
begin
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run1', rows1);
  if (r.received, r.rank_rows, r.price_rows, r.unchanged, r.unlisted) <> (3, 2, 3, 0, 1) then
    raise exception 'run 1: %', r;
  end if;
  -- Same run key again, with a day already written: it is unchanged; the new day is written.
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run1', rows2);
  if (r.rank_rows, r.unchanged) <> (1, 1) then raise exception 'run 1 second call: %', r; end if;
  if (select count(*) from core.reading_run where legacy_run_key = 'test_keepa:run1') <> 1 then
    raise exception 'expected one reading_run per collector run';
  end if;
  if (select rows_read from core.reading_run where legacy_run_key = 'test_keepa:run1') <> 5 then
    raise exception 'rows_read not summed';
  end if;
  update core.reading_run set started_at = '2030-01-01 00:01+00' where legacy_run_key = 'test_keepa:run1';  -- runs in one transaction share now()
  -- A later run: day 3 changed rank (new reading); day 2 lost its Buy Box price: Keepa stopped reporting it, and
  -- the legacy upsert overwrites the day with a null price, so this is a change too (9 Dec 2026 fix).
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run2', rows3);
  if (r.rank_rows, r.price_rows, r.unchanged) <> (2, 1, 0) then raise exception 'run 2: %', r; end if;
  update core.reading_run set started_at = '2030-01-01 00:02+00' where legacy_run_key = 'test_keepa:run2';  -- runs in one transaction share now()
  if (select count(*) from core.rank_rating_observation where listing_id = l) <> 5 then
    raise exception 'rank rows: %', (select count(*) from core.rank_rating_observation where listing_id = l);
  end if;
  -- The latest reading of day 2 has no Buy Box price; the older reading keeps its row (nothing deleted).
  if exists (select 1 from core.price_observation p join core.reading_run rr on rr.id = p.reading_run_id
             where p.listing_id = l and p.observed_at = '2027-04-02 00:00+00' and rr.legacy_run_key = 'test_keepa:run2')
     or (select count(*) from core.price_observation where listing_id = l and observed_at = '2027-04-02 00:00+00') <> 1 then
    raise exception 'day 2 prices wrong';
  end if;
  -- Same rows again: nothing changes.
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run3', rows3);
  if (r.rank_rows, r.unchanged) <> (0, 2) then raise exception 'run 3 (repeat): %', r; end if;
  update core.reading_run set started_at = '2030-01-01 00:03+00' where legacy_run_key = 'test_keepa:run3';  -- runs in one transaction share now()
  -- New Offer price stops on day 1 (rank and the other prices unchanged): a change; the new reading has no new_offer.
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run4',
    '[{"asin":"BTESTL0004","day":"2027-04-01","sales_rank_close":10,"sales_rank_min":9,"buybox_price_close":20.5,"buybox_shipping_close":0,"rating":4.5,"review_count":7,"amazon_in_stock":true}]');
  if (r.rank_rows, r.price_rows) <> (1, 1) then raise exception 'run 4 (new offer stopped): %', r; end if;
  update core.reading_run set started_at = '2030-01-01 00:04+00' where legacy_run_key = 'test_keepa:run4';  -- runs in one transaction share now()
  -- Buy Box shipping changed alone: a change.
  select * into r from core.record_keepa_days('ledlenser', 'test_keepa:run5',
    '[{"asin":"BTESTL0004","day":"2027-04-01","sales_rank_close":10,"sales_rank_min":9,"buybox_price_close":20.5,"buybox_shipping_close":4,"rating":4.5,"review_count":7,"amazon_in_stock":true}]');
  if r.rank_rows <> 1 then raise exception 'run 5 (shipping changed): %', r; end if;
  if (select p.shipping_cents from core.price_observation p join core.reading_run rr on rr.id = p.reading_run_id
      where p.listing_id = l and p.channel = 'buybox' and p.observed_at = '2027-04-01 00:00+00'
        and rr.legacy_run_key = 'test_keepa:run1') <> 0
     or (select p.price_cents from core.price_observation p join core.reading_run rr on rr.id = p.reading_run_id
      where p.listing_id = l and p.channel = 'buybox' and p.observed_at = '2027-04-01 00:00+00'
        and rr.legacy_run_key = 'test_keepa:run1') <> 2050 then
    raise exception 'Buy Box price or shipping not mapped';
  end if;
  if exists (select 1 from core.rank_rating_observation_default) or exists (select 1 from core.price_observation_default) then
    raise exception 'rows landed in a default partition';
  end if;
end $$;

-- Only the backend may call it.
set local role authenticated;
do $$
begin
  perform core.record_keepa_days('ledlenser', 'x', '[]');
  raise exception 'authenticated could call record_keepa_days';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
