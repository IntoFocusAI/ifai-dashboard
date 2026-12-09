-- Core migration Phase 3a (20261208164607, fix 20261208172527): the history copy turns Keepa days, retailer price checks and the
-- Buy Box hash log into core observations, checks its own counts, skips rows outside the 13-month window and
-- hash-log rows that did not change the Featured Offer, and leaves no chunk failed. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

-- One made-up listing per client in the legacy catalogs and in core.
insert into command.fmic_electric_catalog (asin, title) values ('BTESTF0001', 'test fender listing');
insert into ledlenser.catalog (asin, title) values ('BTESTL0001', 'test ledlenser listing');
insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', case client_key when 'fender' then 'BTESTF0001' else 'BTESTL0001' end
from core.tenant where client_key in ('fender', 'ledlenser');

insert into command.fmic_keepa_daily (asin, day, sales_rank_close, sales_rank_min, new_price_close, buybox_price_close,
                                      buybox_shipping_close, amazon_in_stock, rating, review_count)
values ('BTESTF0001', '2025-10-30', 10, 9, 100, 101, 0, true, 4.5, 10),   -- before the window: stays behind
       ('BTESTF0001', '2026-01-05', 11, 9, 100, 101.5, 5, true, 4.5, 10),
       ('BTESTF0001', '2026-01-06', 12, 9, null, 102, null, false, 4.5, 11);
insert into ledlenser.keepa_daily (asin, day, sales_rank_close, buybox_price_close)
values ('BTESTL0001', '2026-02-01', 50, 20);

insert into command.retail_price_observations (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, url, source)
values ('BTESTF0001', 'musicians-friend', 'musiciansfriend.com', '2026-11-20 10:00+00', 'run-1', 'test', 'priced', 9900, 'https://x', 'test'),
       ('BTESTF0001', 'walmart', 'walmart.com', '2026-11-20 11:00+00', null, 'test', 'no_match', null, null, 'test'),
       -- price-search rows with no retailer: channel from the retailer list's domains, else the domain
       ('BTESTF0001', null, 'guitarcenter.com', '2026-11-21 10:00+00', null, 'test', 'priced', 9800, 'https://gc', 'test'),
       ('BTESTF0001', null, 'www.chucklevins.com', '2026-11-21 10:00+00', null, 'test', 'priced', 9700, 'https://cl', 'test');

insert into command.fmic_retail_buybox_map_history (entity_key, row_hash, op, row_data, updated_at) values
  ('BTESTF0001', 'h1', 'SEED', '{"buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER01","offer_price":120.5,"featured_offer_withheld":false}', '2026-11-01 00:00+00'),
  ('BTESTF0001', 'h2', 'UPDATE', '{"buybox_status":"3P Confirmed","buybox_winner":"ATESTSELLER01","offer_price":120.5,"featured_offer_withheld":false,"mf_price":99}', '2026-11-02 00:00+00'),
  ('BTESTF0001', 'h3', 'UPDATE', '{"buybox_status":"Amazon 1P","buybox_winner":"ATVPDKIKX0DER","offer_price":119,"featured_offer_withheld":false}', '2026-11-03 00:00+00');

-- Run the queue to the end, as the cron job would.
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
declare bad text; f uuid := (select id from core.listing where external_id = 'BTESTF0001');
        l uuid := (select id from core.listing where external_id = 'BTESTL0001');
begin
  select string_agg(fn || ' ' || client_key || ' ' || coalesce(month::text, '') || ': ' || error, '; ') into bad
  from migration.backfill_queue where status <> 'done';
  if bad is not null then raise exception 'chunks not done: %', bad; end if;

  if (select count(*) from core.rank_rating_observation where listing_id = f) <> 2 then
    raise exception 'expected 2 Fender rank rows (October day left behind), got %',
      (select count(*) from core.rank_rating_observation where listing_id = f);
  end if;
  -- 2 days x buybox + new_offer (day 1) + new_offer_min (both days have none) ... day1: buybox, new_offer; day2: buybox
  if (select count(*) from core.price_observation where listing_id = f and channel in ('buybox', 'new_offer')) <> 3 then
    raise exception 'unexpected Keepa price rows: %', (select string_agg(channel || ' ' || price_cents, ', ')
      from core.price_observation where listing_id = f);
  end if;
  if (select shipping_cents from core.price_observation where listing_id = f and channel = 'buybox'
      and observed_at = '2026-01-05 00:00+00') <> 500 then
    raise exception 'Buy Box shipping not copied';
  end if;
  if (select amazon_in_stock from core.rank_rating_observation where listing_id = f and observed_at = '2026-01-06 00:00+00') then
    raise exception 'Amazon in-stock flag not copied';
  end if;
  if (select count(*) from core.rank_rating_observation where listing_id = l) <> 1 then
    raise exception 'Ledlenser Keepa row not copied';
  end if;
  -- Retailer checks: channel without hyphens, no-match row kept with its status, its own reading run.
  if (select string_agg(channel || ':' || match_status, ',' order by channel) from core.price_observation
      where listing_id = f and channel in ('musiciansfriend', 'walmart')) <> 'musiciansfriend:priced,walmart:no_match' then
    raise exception 'retailer checks not copied as expected';
  end if;
  if (select string_agg(channel, ',' order by channel) from core.price_observation
      where listing_id = f and price_cents in (9800, 9700)) <> 'chucklevins.com,guitarcenter' then
    raise exception 'channel for rows with no retailer not as expected: %', (select string_agg(channel, ',' order by channel)
      from core.price_observation where listing_id = f and price_cents in (9800, 9700));
  end if;
  -- Buy Box history: h2 changed only a Musician's Friend column, so 2 offer rows; the winner became a seller.
  if (select count(*) from core.offer_observation where listing_id = f) <> 2 then
    raise exception 'expected 2 offer rows, got %', (select count(*) from core.offer_observation where listing_id = f);
  end if;
  if not exists (select 1 from core.offer_observation o join core.seller s on s.id = o.seller_id
                 where o.listing_id = f and s.seller_key = 'ATESTSELLER01' and o.offer_price_cents = 12050) then
    raise exception 'offer winner or price not copied';
  end if;
  -- Rows went to monthly partitions, not the default ones.
  if exists (select 1 from core.price_observation_default) or exists (select 1 from core.offer_observation_default)
     or exists (select 1 from core.rank_rating_observation_default) then
    raise exception 'rows landed in a default partition';
  end if;
  if not exists (select 1 from migration.backfill_check where phase = '3a' and step = 'keepa_daily before 2025-11-01'
                 and client_key = 'fender' and core_count = 0) then
    raise exception 'rows before the window are not reported';
  end if;
end $$;

rollback;
