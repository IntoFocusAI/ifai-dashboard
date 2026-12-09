-- Core migration Phase 4: core.record_smartscout copies one SmartScout snapshot to core.market_estimate,
-- keeps ASINs that are not core listings (listing_id null), maps money to cents, adds nothing on a retry,
-- adds a newer row when a same-day re-run changed values, and keeps one reading_run per legacy load.
-- Works for both clients' legacy tables. Only service_role may call it; authenticated reads only its own
-- tenants' rows. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTSS001' from core.tenant where client_key = 'ledlenser';

insert into ledlenser.smartscout_products (asin, snapshot_date, title, est_monthly_units, est_monthly_revenue,
  ttm_revenue, buybox_price, review_rating, collector_version, loaded_at)
values ('BTESTSS001', '2027-05-03', 'Listed lamp', 40, 1234.56, 15000.10, 30.86, 4.6, 'test_ss_v1', '2027-05-03 16:30+00'),
       ('BTESTSS002', '2027-05-03', 'Unlisted lamp', 5, 99.99, null, 19.99, null, 'test_ss_v1', '2027-05-03 16:30+00');
insert into command.fmic_smartscout_products (asin, snapshot_date, title, est_monthly_units, est_monthly_revenue,
  collector_version, loaded_at)
values ('BTESTSSF01', '2027-05-03', 'Fender row', 7, 700, 'test_ss_v1', '2027-05-03 08:00+00');

do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTSS001');
begin
  select * into r from core.record_smartscout('ledlenser', '2027-05-03');
  if (r.rows_read, r.written, r.unchanged, r.unlisted) <> (2, 2, 0, 1) then raise exception 'first copy: %', r; end if;
  if (select (listing_id, est_monthly_revenue_cents, ttm_revenue_cents, buybox_price_cents, review_rating, observed_at)
      from core.market_estimate where asin = 'BTESTSS001')
     is distinct from (l, 123456::bigint, 1500010::bigint, 3086, 4.6::numeric(2,1), '2027-05-03 16:30+00'::timestamptz) then
    raise exception 'mapping wrong';
  end if;
  if (select listing_id from core.market_estimate where asin = 'BTESTSS002') is not null then
    raise exception 'unlisted ASIN got a listing';
  end if;

  -- Retry adds nothing.
  select * into r from core.record_smartscout('ledlenser', '2027-05-03');
  if (r.written, r.unchanged) <> (0, 2) then raise exception 'retry: %', r; end if;

  -- Same-day re-run that changed one ASIN: one newer row, in a new reading_run for the new load.
  update ledlenser.smartscout_products set est_monthly_units = case asin when 'BTESTSS001' then 41 else est_monthly_units end, loaded_at = '2027-05-03 18:00+00'
   where snapshot_date = '2027-05-03';
  select * into r from core.record_smartscout('ledlenser', '2027-05-03');
  if (r.written, r.unchanged) <> (1, 1) then raise exception 're-run: %', r; end if;
  if (select est_monthly_units from core.market_estimate where asin = 'BTESTSS001'
      order by observed_at desc limit 1) <> 41 then raise exception 'latest row not the re-run'; end if;
  if (select count(*) from core.reading_run where source = 'smartscout' and legacy_run_key like 'smartscout:2027-05-03:%'
      and tenant_id = (select id from core.tenant where client_key = 'ledlenser')) <> 2 then
    raise exception 'expected one reading_run per load';
  end if;

  -- Fender reads its own legacy table; a date with no rows writes nothing.
  select * into r from core.record_smartscout('fender', '2027-05-03');
  if (r.rows_read, r.written, r.unlisted) <> (1, 1, 1) then raise exception 'fender: %', r; end if;
  select * into r from core.record_smartscout('fender', '2027-05-04');
  if (r.rows_read, r.written) <> (0, 0) then raise exception 'empty date: %', r; end if;
end $$;

-- Only the backend may call it.
set local role authenticated;
do $$
begin
  perform core.record_smartscout('ledlenser', '2027-05-03');
  raise exception 'authenticated could call record_smartscout';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
