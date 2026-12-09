-- Core migration Phase 4 (20261208193408): core.record_retail_checks writes a retailer checker's rows to core
-- once (a retry adds nothing), keeps priced, no_match and check_failed rows, maps the channel from the domain
-- when the retailer is missing, counts ASINs that are not core listings, keeps one reading_run per collector
-- run, and lets the catch-up copy add nothing on top. Only service_role may call it. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTL0005' from core.tenant where client_key = 'ledlenser';

do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTL0005');
  rows1 jsonb := '[{"asin":"BTESTL0005","retailer":"walmart","domain":"walmart.com","observed_at":"2027-04-01T10:00:00Z","status":"priced","item_cents":4999,"url":"https://w/1","title":"Ledlenser H7R","seller":"River City Tools","match_confidence":0.9,"collector":"ledlenser_walmart_v5","source":"retailer_checker"},
                   {"asin":"BTESTL0005","retailer":null,"domain":"www.walmart.com","observed_at":"2027-04-01T11:00:00Z","status":"no_match","url":"https://w/s","collector":"ledlenser_walmart_v5"},
                   {"asin":"BNOTINCORE","retailer":"walmart","domain":"walmart.com","observed_at":"2027-04-01T10:00:00Z","status":"check_failed","title":"check failed: x"}]';
begin
  select * into r from core.record_retail_checks('ledlenser', 'test_wmt:run1', rows1);
  if (r.received, r.written, r.already, r.unlisted) <> (3, 2, 0, 1) then raise exception 'run 1: %', r; end if;
  -- A retry of the same rows writes nothing more.
  select * into r from core.record_retail_checks('ledlenser', 'test_wmt:run1', rows1);
  if (r.written, r.already) <> (0, 2) then raise exception 'retry: %', r; end if;
  if (select count(*) from core.reading_run
      where legacy_run_key = 'ledlenser_private.retail_price_observations:test_wmt:run1') <> 1 then
    raise exception 'expected one reading_run per collector run';
  end if;
  if (select string_agg(coalesce(price_cents::text, '-') || '/' || match_status || '/' || channel, ',' order by observed_at)
      from core.price_observation where listing_id = l) <> '4999/priced/walmart,-/no_match/walmart' then
    raise exception 'rows: %', (select string_agg(coalesce(price_cents::text, '-') || '/' || match_status || '/' || channel, ','
      order by observed_at) from core.price_observation where listing_id = l);
  end if;
  if (select store_seller_name from core.price_observation where listing_id = l and match_status = 'priced') <> 'River City Tools' then
    raise exception 'seller not mapped';
  end if;
  if exists (select 1 from core.price_observation_default) then raise exception 'rows landed in a default partition'; end if;
end $$;

-- The catch-up copy finds the same rows in the legacy table and adds nothing.
insert into ledlenser_private.retail_price_observations (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, url, source)
values ('BTESTL0005', 'walmart', 'walmart.com', '2027-04-01 10:00+00', 'test_wmt:run1', 'ledlenser_walmart_v5', 'priced', 4999, 'https://w/1', 'retailer_checker');
do $$
declare r record;
begin
  select * into r from migration.bf_cu_retail('ledlenser', current_date);
  if r.core_count <> 0 then raise exception 'catch-up copied a row already written: %', r; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_retail_checks('ledlenser', 'x', '[]');
  raise exception 'authenticated could call record_retail_checks';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
