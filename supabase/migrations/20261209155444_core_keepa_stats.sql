-- Core migration Phase 4b: Keepa stats in core, and the Keepa day writer records a price Keepa stopped reporting
-- (docs/core-migration.md, "Gaps found": Keepa stats; Keepa writer keeps a price Keepa stopped reporting).
--
-- ADDITIVE ONLY. Changes:
--   1. core.listing_stat_observation (new table): Keepa product stats per ASIN per catalog-harvest reading,
--      copied from the legacy stats tables (command.fmic_keepa_stats, ledlenser.keepa_stats; one row per ASIN,
--      overwritten by the catalog harvester, no client key). Same population as legacy: every ASIN the harvester
--      read is kept; listing_id is null when the ASIN is not a core Amazon listing. Append-only; readers take the
--      latest row per ASIN. Money in cents. Kept: current, average and drop counts of sales rank, current New,
--      Buy Box, Amazon and list prices, offer counts, 30/90-day out-of-stock percentages, Buy Box owner, rating,
--      reviews, monthly sold. Not kept: the raw Keepa stats object, price averages and min/max (the raw Keepa
--      response stays in Toolbelt storage at raw_payload_ref).
--   2. core.record_keepa_stats(client, run key, asins): copies those ASINs' legacy stats rows to core (all ASINs
--      when asins is null). A row whose values equal the ASIN's latest core row is skipped, so a retry adds
--      nothing. One reading_run per run key (source 'keepa_stats'). The catalog harvesters call it after their
--      legacy write, with the page's ASINs.
--   3. Backfill: every current legacy stats row of both clients (run key 'backfill:keepa_stats:2026-12-09').
--   4. core.record_keepa_days (create or replace, same signature): a day is now "changed" when any field or any
--      price channel differs from the latest core reading of that day, comparing the prices written with that
--      reading, a missing price included. Before, a price Keepa stopped reporting (legacy: the re-read day's
--      close is null and the upsert overwrites the row, so legacy counts the day out of stock) did not count as
--      a change, so core kept the old price and counted the day in stock. The new reading writes only the prices
--      Keepa still reports, so the day reads out of stock in core as in legacy.
--   5. Repair: the legacy Keepa days since 24 Nov 2026 go through the fixed writer (run key
--      'repair:keepa_price_stop:2026-12-09'); only days that differ get a new reading. No core row is changed or
--      deleted. (Every legacy day before 24 Nov already matched core on 9 Dec.)
--
-- Applied to prod 9 Dec 2026 15:54 UTC by Claude for Brian Watson (version 20261209155444; shorter header in the
-- applied text). Backfill: Fender 3,811 and Ledlenser 947 stats rows (all legacy rows). Repair: 53,997 Fender and
-- 3,443 Ledlenser legacy days passed; 5 Fender days got a newer reading (the three 1 Dec days, plus two 7 Dec days
-- whose re-read rank Phase 4 had not copied yet); Ledlenser none.
--
-- Undo: drop function core.record_keepa_stats(text, text, text[]); drop table core.listing_stat_observation;
--       re-apply core.record_keepa_days from 20261208190250_core_record_keepa_days.sql; the repair readings are
--       ordinary core rows (reading_run legacy_run_key 'repair:keepa_price_stop:2026-12-09').

-- ===== 1. Table =====

create table core.listing_stat_observation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid references core.listing(id),
  asin text not null,
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  source text not null default 'keepa',
  source_updated_at timestamptz,
  raw_payload_ref text,
  sales_rank_current integer,
  sales_rank_avg_30 integer,
  sales_rank_avg_90 integer,
  sales_rank_avg_180 integer,
  sales_rank_avg_365 integer,
  sales_rank_drops_30 integer,
  sales_rank_drops_90 integer,
  sales_rank_drops_180 integer,
  sales_rank_drops_365 integer,
  new_price_cents integer,
  buybox_price_cents integer,
  amazon_price_cents integer,
  list_price_cents integer,
  new_offer_count integer,
  total_offer_count integer,
  amazon_oos_pct_30 integer,
  amazon_oos_pct_90 integer,
  new_oos_pct_30 integer,
  new_oos_pct_90 integer,
  buybox_is_amazon boolean,
  buybox_seller_id text,
  rating numeric(2,1),
  review_count integer,
  monthly_sold integer
);
create index listing_stat_observation_asin on core.listing_stat_observation (tenant_id, asin, observed_at desc);
create index listing_stat_observation_listing on core.listing_stat_observation (listing_id, observed_at desc);
create index listing_stat_observation_run on core.listing_stat_observation (reading_run_id);
comment on table core.listing_stat_observation is
  'Keepa product stats (current and average sales rank, rank drops, current prices, offer counts, stock percentages) per ASIN per reading. listing_id null when the ASIN is not a core listing. Append-only; readers take the latest row per ASIN. Money in cents.';

alter table core.listing_stat_observation enable row level security;
create policy listing_stat_observation_read on core.listing_stat_observation for select to authenticated
  using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)));
revoke all on core.listing_stat_observation from public, anon, authenticated, service_role;
grant select on core.listing_stat_observation to authenticated;
grant select, insert on core.listing_stat_observation to service_role;

-- ===== 2. Writer =====

create or replace function core.record_keepa_stats(p_client text, p_run_key text, p_asins text[] default null,
  out rows_read integer, out written integer, out unchanged integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_legacy text;
  v_run uuid;
  v_read integer;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  v_legacy := case p_client when 'ledlenser' then 'ledlenser.keepa_stats'
                            when 'fender' then 'command.fmic_keepa_stats' end;
  if v_legacy is null then raise exception 'no Keepa stats table for client %', p_client; end if;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;

  perform pg_advisory_xact_lock(hashtext('core.record_keepa_stats:' || p_client));

  drop table if exists pg_temp._rks;
  execute format($q$
    create temp table _rks on commit drop as
    select s.asin, l.id as listing_id, s.checked_at, s.keepa_last_update, s.raw_payload_ref, s.collector_version,
      s.sales_rank_current, s.sales_rank_avg30, s.sales_rank_avg90, s.sales_rank_avg180, s.sales_rank_avg365,
      s.sales_rank_drops_30, s.sales_rank_drops_90, s.sales_rank_drops_180, s.sales_rank_drops_365,
      round(s.new_price_current * 100)::integer as new_price_cents,
      round(s.buybox_price_current * 100)::integer as buybox_price_cents,
      round(s.amazon_price_current * 100)::integer as amazon_price_cents,
      round(s.list_price_current * 100)::integer as list_price_cents,
      s.new_offer_count_current, s.total_offer_count, s.amazon_oos_pct_30, s.amazon_oos_pct_90,
      s.new_oos_pct_30, s.new_oos_pct_90, s.buybox_is_amazon, s.buybox_seller_id, s.rating_current,
      s.review_count_current, s.monthly_sold, false as changed
    from %s s
    left join core.listing l on l.tenant_id = %L and l.retailer = 'amazon' and l.external_id = s.asin
    where $1 is null or s.asin = any($1)$q$, v_legacy, v_tenant) using p_asins;

  v_read := (select count(*) from _rks);
  rows_read := v_read;
  unlisted := (select count(*) from _rks where listing_id is null);
  written := 0;

  -- Changed = differs from the latest core row for that ASIN (or there is none). Keepa's own update time alone is
  -- not a change.
  update _rks s set changed = true
  where not exists (
    select 1 from (select m.* from core.listing_stat_observation m
                   where m.tenant_id = v_tenant and m.asin = s.asin
                   order by m.observed_at desc, m.id desc limit 1) m
    where m.listing_id is not distinct from s.listing_id
      and m.sales_rank_current is not distinct from s.sales_rank_current
      and m.sales_rank_avg_30 is not distinct from s.sales_rank_avg30
      and m.sales_rank_avg_90 is not distinct from s.sales_rank_avg90
      and m.sales_rank_avg_180 is not distinct from s.sales_rank_avg180
      and m.sales_rank_avg_365 is not distinct from s.sales_rank_avg365
      and m.sales_rank_drops_30 is not distinct from s.sales_rank_drops_30
      and m.sales_rank_drops_90 is not distinct from s.sales_rank_drops_90
      and m.sales_rank_drops_180 is not distinct from s.sales_rank_drops_180
      and m.sales_rank_drops_365 is not distinct from s.sales_rank_drops_365
      and m.new_price_cents is not distinct from s.new_price_cents
      and m.buybox_price_cents is not distinct from s.buybox_price_cents
      and m.amazon_price_cents is not distinct from s.amazon_price_cents
      and m.list_price_cents is not distinct from s.list_price_cents
      and m.new_offer_count is not distinct from s.new_offer_count_current
      and m.total_offer_count is not distinct from s.total_offer_count
      and m.amazon_oos_pct_30 is not distinct from s.amazon_oos_pct_30
      and m.amazon_oos_pct_90 is not distinct from s.amazon_oos_pct_90
      and m.new_oos_pct_30 is not distinct from s.new_oos_pct_30
      and m.new_oos_pct_90 is not distinct from s.new_oos_pct_90
      and m.buybox_is_amazon is not distinct from s.buybox_is_amazon
      and m.buybox_seller_id is not distinct from s.buybox_seller_id
      and m.rating is not distinct from s.rating_current
      and m.review_count is not distinct from s.review_count_current
      and m.monthly_sold is not distinct from s.monthly_sold);

  if exists (select 1 from _rks where changed) then
    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'keepa_stats' and legacy_run_key = p_run_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                    rows_read, detail)
      values (v_tenant, 'keepa_stats', split_part(p_run_key, ':', 1), 'collector', now(), 'running', p_run_key, 0,
              jsonb_build_object('phase', '4b', 'collector_version', (select max(collector_version) from _rks)))
      returning id into v_run;
    end if;

    insert into core.listing_stat_observation (tenant_id, listing_id, asin, reading_run_id, observed_at, source,
      source_updated_at, raw_payload_ref, sales_rank_current, sales_rank_avg_30, sales_rank_avg_90, sales_rank_avg_180,
      sales_rank_avg_365, sales_rank_drops_30, sales_rank_drops_90, sales_rank_drops_180, sales_rank_drops_365,
      new_price_cents, buybox_price_cents, amazon_price_cents, list_price_cents, new_offer_count, total_offer_count,
      amazon_oos_pct_30, amazon_oos_pct_90, new_oos_pct_30, new_oos_pct_90, buybox_is_amazon, buybox_seller_id,
      rating, review_count, monthly_sold)
    select v_tenant, s.listing_id, s.asin, v_run, s.checked_at, 'keepa', s.keepa_last_update, s.raw_payload_ref,
      s.sales_rank_current, s.sales_rank_avg30, s.sales_rank_avg90, s.sales_rank_avg180, s.sales_rank_avg365,
      s.sales_rank_drops_30, s.sales_rank_drops_90, s.sales_rank_drops_180, s.sales_rank_drops_365,
      s.new_price_cents, s.buybox_price_cents, s.amazon_price_cents, s.list_price_cents, s.new_offer_count_current,
      s.total_offer_count, s.amazon_oos_pct_30, s.amazon_oos_pct_90, s.new_oos_pct_30, s.new_oos_pct_90,
      s.buybox_is_amazon, s.buybox_seller_id, s.rating_current, s.review_count_current, s.monthly_sold
    from _rks s where s.changed;
    get diagnostics written = row_count;

    update core.reading_run
       set rows_read = coalesce(core.reading_run.rows_read, 0) + v_read, finished_at = now(), status = 'completed'
     where id = v_run;
  end if;

  unchanged := rows_read - written;
  drop table _rks;
end $$;

revoke all on function core.record_keepa_stats(text, text, text[]) from public, anon, authenticated;
grant execute on function core.record_keepa_stats(text, text, text[]) to service_role;
comment on function core.record_keepa_stats(text, text, text[]) is
  'Phase 4b: copies Keepa stats rows (all, or the given ASINs) from the client''s legacy stats table to core.listing_stat_observation. Skips ASINs unchanged since their latest core row.';

-- ===== 4. Keepa day writer: a price Keepa stopped reporting is a change =====

create or replace function core.record_keepa_days(p_client text, p_run_key text, p_rows jsonb,
  out received integer, out rank_rows integer, out price_rows integer, out unchanged integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;

  -- One reading_run per collector run, even when its workers call in parallel.
  perform pg_advisory_xact_lock(hashtext('core.record_keepa_days:' || p_client || ':' || p_run_key));
  select id into v_run from core.reading_run
  where tenant_id = v_tenant and source = 'keepa' and legacy_run_key = p_run_key
  order by started_at limit 1;
  if v_run is null then
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                  rows_read, detail)
    values (v_tenant, 'keepa', split_part(p_run_key, ':', 1), 'collector', now(), 'running', p_run_key, 0,
            jsonb_build_object('phase', '4'))
    returning id into v_run;
  end if;

  drop table if exists pg_temp._rkd;
  create temp table _rkd on commit drop as
  select l.id as listing_id, (r->>'day')::date as day, r->>'asin' as asin,
         (nullif(r->>'sales_rank_close', ''))::numeric::integer as sales_rank,
         (nullif(r->>'sales_rank_min', ''))::numeric::integer as sales_rank_min,
         (nullif(r->>'sales_rank_avg', ''))::numeric::integer as sales_rank_avg,
         (nullif(r->>'sales_rank_drops', ''))::numeric::integer as sales_rank_drops,
         (nullif(r->>'amazon_in_stock', ''))::boolean as amazon_in_stock,
         (nullif(r->>'rating', ''))::numeric(3,2) as rating,
         (nullif(r->>'review_count', ''))::numeric::integer as review_count,
         round((nullif(r->>'buybox_price_close', ''))::numeric * 100)::integer as bb,
         round((nullif(r->>'buybox_shipping_close', ''))::numeric * 100)::integer as bb_ship,
         round((nullif(r->>'new_price_close', ''))::numeric * 100)::integer as new_close,
         round((nullif(r->>'new_price_min', ''))::numeric * 100)::integer as new_min,
         round((nullif(r->>'amazon_price_close', ''))::numeric * 100)::integer as amz,
         coalesce(nullif(r->>'source', ''), 'keepa') as source,
         false as changed
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = r->>'asin';

  received := (select count(*) from _rkd);
  unlisted := (select count(*) from _rkd where listing_id is null);

  -- Changed = differs from the latest core reading of that listing and day (or there is none). The latest reading
  -- is the one readers use (core_read._amazon_stock_day); its prices are the ones written with it, and a price
  -- channel it has that the new row lacks (Keepa stopped reporting it) is a change, as in the legacy upsert.
  update _rkd k set changed = true
  where k.listing_id is not null and not exists (
    select 1
    from (select r.* from core.rank_rating_observation r left join core.reading_run rr on rr.id = r.reading_run_id
          where r.listing_id = k.listing_id and r.observed_at = k.day::timestamp at time zone 'UTC'
          order by rr.started_at desc nulls last, r.id desc limit 1) lr
    where lr.sales_rank is not distinct from k.sales_rank and lr.sales_rank_min is not distinct from k.sales_rank_min
      and lr.sales_rank_avg is not distinct from k.sales_rank_avg
      and lr.sales_rank_drops is not distinct from k.sales_rank_drops
      and lr.amazon_in_stock is not distinct from k.amazon_in_stock and lr.rating is not distinct from k.rating
      and lr.review_count is not distinct from k.review_count
      and not exists (
        select 1 from (values ('buybox', k.bb, k.bb_ship), ('new_offer', k.new_close, null::integer),
                              ('new_offer_min', k.new_min, null::integer), ('amazon_direct', k.amz, null::integer)) v(channel, cents, ship)
        left join lateral (
          select p.price_cents, p.shipping_cents from core.price_observation p
          where p.listing_id = k.listing_id and p.channel = v.channel
            and p.observed_at = k.day::timestamp at time zone 'UTC' and p.reading_run_id = lr.reading_run_id
          order by p.id desc limit 1) cp on true
        where cp.price_cents is distinct from v.cents
           or (v.channel = 'buybox' and v.cents is not null and cp.shipping_cents is distinct from v.ship)));

  insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank,
    sales_rank_min, sales_rank_avg, sales_rank_drops, amazon_in_stock, rating, review_count, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', k.sales_rank, k.sales_rank_min,
         k.sales_rank_avg, k.sales_rank_drops, k.amazon_in_stock, k.rating, k.review_count, k.source
  from _rkd k where k.changed;
  get diagnostics rank_rows = row_count;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, price_cents,
                                      shipping_cents, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', v.channel, v.cents, v.ship, k.source
  from _rkd k
  cross join lateral (values ('buybox', k.bb, k.bb_ship), ('new_offer', k.new_close, null::integer),
                             ('new_offer_min', k.new_min, null::integer), ('amazon_direct', k.amz, null::integer)) v(channel, cents, ship)
  where k.changed and v.cents is not null;
  get diagnostics price_rows = row_count;

  unchanged := received - unlisted - rank_rows;
  update core.reading_run
     set rows_read = coalesce(rows_read, 0) + received, finished_at = now(), status = 'completed'
   where id = v_run;
  drop table _rkd;
end $$;

revoke all on function core.record_keepa_days(text, text, jsonb) from public, anon, authenticated;
grant execute on function core.record_keepa_days(text, text, jsonb) to service_role;
comment on function core.record_keepa_days(text, text, jsonb) is
  'Phase 4: Keepa collectors write their daily rows to core (same rows as the legacy keepa_daily upsert). Skips days unchanged since the latest core reading; a price Keepa stopped reporting counts as a change (9 Dec 2026).';

-- ===== 3. Backfill and 5. repair =====

select core.record_keepa_stats(c, 'backfill:keepa_stats:2026-12-09', null)
from unnest(array['fender', 'ledlenser']) c
where exists (select 1 from core.tenant t where t.client_key = c);

do $$
declare c text; v_legacy text; v_rows jsonb;
begin
  foreach c in array array['fender', 'ledlenser'] loop
    continue when not exists (select 1 from core.tenant t where t.client_key = c);
    v_legacy := case c when 'fender' then 'command.fmic_keepa_daily' else 'ledlenser.keepa_daily' end;
    execute format('select jsonb_agg(to_jsonb(k)) from %s k where k.day >= date ''2026-11-24''', v_legacy) into v_rows;
    if v_rows is not null then
      perform core.record_keepa_days(c, 'repair:keepa_price_stop:2026-12-09', v_rows);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
