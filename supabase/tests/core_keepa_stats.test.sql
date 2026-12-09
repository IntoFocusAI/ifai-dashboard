-- Core migration Phase 4b (20261209155444): core.record_keepa_stats copies Keepa stats rows from either client's
-- legacy stats table to core.listing_stat_observation: the given ASINs (or all), money in cents, ASINs that are
-- not core listings kept with listing_id null, nothing added on a retry, a newer row when values changed, one
-- reading_run per run key. Only service_role may call it; a signed-in member reads only its own tenant's rows.
-- Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTKS001' from core.tenant where client_key = 'ledlenser';
insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTKSF01' from core.tenant where client_key = 'fender';

insert into ledlenser.keepa_stats (asin, checked_at, keepa_last_update, collector_version, sales_rank_current,
  sales_rank_drops_30, sales_rank_drops_90, new_price_current, buybox_price_current, rating_current, buybox_is_amazon)
values ('BTESTKS001', '2027-05-03 10:00+00', '2027-05-03 09:00+00', 'test_v1', 1234, 12, 40, 49.99, 51.5, 4.6, false),
       ('BTESTKS002', '2027-05-03 10:00+00', null, 'test_v1', 99, null, null, null, null, null, null);
insert into command.fmic_keepa_stats (asin, checked_at, sales_rank_current, sales_rank_drops_30)
values ('BTESTKSF01', '2027-05-03 11:00+00', 777, 3);

do $$
declare r record; m record;
begin
  -- Only the named ASINs.
  select * into r from core.record_keepa_stats('ledlenser', 'test_ks:run1', array['BTESTKS001', 'BTESTKS002']);
  if (r.rows_read, r.written, r.unchanged, r.unlisted) <> (2, 2, 0, 1) then raise exception 'run 1: %', r; end if;
  select * into strict m from core.listing_stat_observation where asin = 'BTESTKS001';
  if (m.listing_id is null, m.observed_at, m.source_updated_at, m.sales_rank_current, m.sales_rank_drops_30,
      m.sales_rank_drops_90, m.new_price_cents, m.buybox_price_cents, m.rating, m.buybox_is_amazon, m.source)
     is distinct from (false, '2027-05-03 10:00+00'::timestamptz, '2027-05-03 09:00+00'::timestamptz, 1234, 12, 40,
                       4999, 5150, 4.6::numeric(2,1), false, 'keepa'::text) then
    raise exception 'mapping: %', m;
  end if;
  if (select listing_id from core.listing_stat_observation where asin = 'BTESTKS002') is not null then
    raise exception 'unlisted ASIN should keep listing_id null';
  end if;
  -- Retry: nothing new.
  select * into r from core.record_keepa_stats('ledlenser', 'test_ks:run1', array['BTESTKS001', 'BTESTKS002']);
  if (r.written, r.unchanged) <> (0, 2) then raise exception 'retry: %', r; end if;
  -- The harvester re-reads one ASIN with a new rank: one newer row under the new run key.
  update ledlenser.keepa_stats set sales_rank_current = 1500, checked_at = '2027-05-04 10:00+00' where asin = 'BTESTKS001';
  select * into r from core.record_keepa_stats('ledlenser', 'test_ks:run2', null);
  if r.written <> 1 then raise exception 'run 2 (rows already copied must be skipped): %', r; end if;
  if (select sales_rank_current from core.listing_stat_observation where asin = 'BTESTKS001'
      order by observed_at desc limit 1) <> 1500 then
    raise exception 'latest row not the newer reading';
  end if;
  if (select count(*) from core.reading_run where legacy_run_key like 'test_ks:%' and source = 'keepa_stats') <> 2 then
    raise exception 'one reading_run per run key expected';
  end if;
  -- Fender reads its own table.
  select * into r from core.record_keepa_stats('fender', 'test_ks:f1', null);
  if (select sales_rank_current from core.listing_stat_observation o join core.tenant t on t.id = o.tenant_id
      where t.client_key = 'fender' and o.asin = 'BTESTKSF01') <> 777 then
    raise exception 'fender row missing';
  end if;
end $$;

-- Only the backend may call it.
set local role authenticated;
do $$
begin
  perform core.record_keepa_stats('ledlenser', 'x', null);
  raise exception 'authenticated could call record_keepa_stats';
exception when insufficient_privilege then null;
end $$;
reset role;

-- A Fender member sees only Fender stats rows (RLS on the table).
do $$
declare v text;
begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  select string_agg(distinct asin, ',' order by asin) into v from core.listing_stat_observation where asin like 'BTESTKS%';
  reset role;
  if v is distinct from 'BTESTKSF01' then raise exception 'fender member saw %', v; end if;
end $$;

rollback;
