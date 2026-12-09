-- Core migration Phase 5 (sales and stock): core_read views for SmartScout sales estimates and Keepa stock history
-- (docs/core-migration.md, Phase 5).
--
-- ADDITIVE ONLY. Adds three views in core_read, built on core (no legacy table is read):
--   - core_read._amazon_stock_day (helper): one row per Amazon listing and Keepa day for the last 365 days, for
--     the listings whose Featured Offer core has read (the legacy population). Each day is the latest reading
--     of that listing and day (core keeps every reading; record_keepa_days adds a new one when a day changes),
--     and its prices are the ones written with that reading: in stock = a new_offer price, Buy Box = a buybox
--     price. checked_at is the reading's start time when the reading started after the day began (a collector
--     or catch-up run), null for the Phase 3 monthly copy, whose start time is the start of the month.
--   - core_read.canvas_listing_sales_loss_v2: same columns as public/ledlenser.canvas_listing_sales_loss_v2
--     (command.mv_listing_sales_loss_v2), with client_key first. SmartScout inputs come from
--     core.market_estimate (latest snapshot per ASIN, latest row within it; cents back to dollars).
--   - core_read.canvas_listing_offer_state_v2: same columns as public/ledlenser.canvas_listing_offer_state_v2
--     (command.mv_listing_offer_state_v2), with client_key first.
-- Speed: the legacy views read hourly materialized views (command/ledlenser.mv_listing_sales_loss_v2 and
-- mv_listing_offer_state_v2). These are plain views. On production (9 Dec 2026, EXPLAIN ANALYZE, no RLS) the
-- Fender stock-day helper alone takes about 4.5 s (380K listing-days), over the app's 3 s read timeout, so
-- before the app reads them they need the same treatment: a materialized view of this SQL refreshed hourly,
-- read through a member-checked wrapper (proposed, not built here).
--
-- Parity on production, 9 Dec 2026: Fender 1,223 of 1,223 listings and Ledlenser 214 of 226 (the 12 missing are
-- catalog-priced listings with no Buy Box map row; see current_price below); every day count and dollar figure
-- equal for Ledlenser; Fender differences come from data newer than the hourly legacy refresh and the Keepa
-- writer keeping a price Keepa stopped reporting. Offer states: Ledlenser 846 = 846, Fender 4,193 vs 4,191.
--
-- Gaps (core does not hold the data; the columns are null until it does):
--   - current_price: the catalog harvest price is not copied to core (record_catalog_content keeps no price).
--     The legacy population also takes catalog rows with a price and no Buy Box map row (14 Ledlenser listings
--     on 9 Dec); those are missing here.
--   - sales_rank_current, sales_rank_drops_30, sales_rank_drops_90: Keepa stats (keepa_stats) have no core table.
--
-- security_invoker: core row-level security decides which tenants a signed-in user sees. SELECT for
-- authenticated and service_role only.
--
-- Applied to prod 9 Dec 2026 15:32 UTC by Claude for Brian Watson (version 20261209153236).
--
-- Undo: drop view core_read.canvas_listing_offer_state_v2; drop view core_read.canvas_listing_sales_loss_v2;
--       drop view core_read._amazon_stock_day;

create view core_read._amazon_stock_day with (security_invoker = true) as
with pop as (
  select l.tenant_id, l.id as listing_id, l.external_id as asin
  from core.listing l
  where l.retailer = 'amazon'
    and exists (select 1 from core.offer_observation o where o.listing_id = l.id)
), rk as (
  -- The latest reading of each listing and day.
  select distinct on (r.listing_id, r.observed_at)
    r.tenant_id, r.listing_id, pop.asin, r.observed_at, r.reading_run_id, r.sales_rank_drops, rr.started_at
  from core.rank_rating_observation r
  join pop on pop.listing_id = r.listing_id
  left join core.reading_run rr on rr.id = r.reading_run_id
  where r.observed_at >= (current_date - 364)::timestamp at time zone 'UTC'
  order by r.listing_id, r.observed_at, rr.started_at desc nulls last, r.id desc
), pr as (
  -- The new-offer and Buy Box prices written with each reading.
  select po.listing_id, po.observed_at, po.reading_run_id,
    bool_or(po.channel = 'new_offer') as has_new_offer, bool_or(po.channel = 'buybox') as has_buybox
  from core.price_observation po
  join pop on pop.listing_id = po.listing_id
  where po.observed_at >= (current_date - 364)::timestamp at time zone 'UTC' and po.channel in ('new_offer', 'buybox')
  group by po.listing_id, po.observed_at, po.reading_run_id
)
select rk.tenant_id, rk.listing_id, rk.asin,
  (rk.observed_at at time zone 'UTC')::date as day,
  rk.sales_rank_drops,
  coalesce(pr.has_new_offer, false) as in_stock,
  coalesce(pr.has_buybox, false) as has_buy_box,
  case when rk.started_at > rk.observed_at then rk.started_at end as checked_at
from rk
left join pr on pr.listing_id = rk.listing_id and pr.observed_at = rk.observed_at
  and pr.reading_run_id = rk.reading_run_id;

comment on view core_read._amazon_stock_day is
  'Helper for the sales and stock views: latest Keepa reading per Amazon listing and day, last 365 days, listings whose Featured Offer core has read. in_stock = a new-offer price that day; has_buy_box = a Buy Box price.';

create view core_read.canvas_listing_sales_loss_v2 with (security_invoker = true) as
with pop as (
  select l.tenant_id, l.id as listing_id, l.external_id as asin, l.title, coalesce(l.is_bundle, false) as is_bundle,
    o.detail->>'featured_offer_state' as featured_offer_state,
    (o.detail->>'featured_offer_checked_at')::timestamptz as featured_offer_checked_at
  from core.listing l
  cross join lateral (
    select oo.detail from core.offer_observation oo
    where oo.listing_id = l.id
    order by oo.observed_at desc, oo.id desc limit 1
  ) o
  where l.retailer = 'amazon'
), ss as (
  select distinct on (m.tenant_id, m.asin) m.tenant_id, m.asin, m.snapshot_date, m.est_monthly_units,
    round(m.est_monthly_revenue_cents / 100.0, 2)::numeric(14,2) as est_monthly_revenue,
    round(m.ttm_revenue_cents / 100.0, 2)::numeric(14,2) as ttm_revenue,
    round(m.prev_12m_revenue_cents / 100.0, 2)::numeric(14,2) as prev_12m_revenue
  from core.market_estimate m
  order by m.tenant_id, m.asin, m.snapshot_date desc, m.observed_at desc, m.id desc
), k as (
  select * from core_read._amazon_stock_day
), d as (
  select listing_id,
    min(day) as history_from,
    max(day) as history_through,
    max(checked_at) as keepa_checked_at,
    max(day) filter (where in_stock) as last_in_stock_day,
    count(*) filter (where day > current_date - 30) as observed_days_30,
    count(*) filter (where day > current_date - 30 and in_stock) as in_stock_days_30,
    count(*) filter (where day > current_date - 30 and not in_stock) as oos_days_30,
    count(*) filter (where day > current_date - 30 and in_stock and not has_buy_box) as no_buy_box_days_30,
    count(*) filter (where day > current_date - 90) as observed_days_90,
    count(*) filter (where day > current_date - 90 and not in_stock) as oos_days_90,
    count(*) filter (where day > current_date - 90 and in_stock and not has_buy_box) as no_buy_box_days_90,
    count(*) as observed_days_365,
    count(*) filter (where in_stock) as in_stock_days_365,
    count(*) filter (where not in_stock) as oos_days_365,
    count(*) filter (where in_stock and not has_buy_box) as no_buy_box_days_365
  from k group by listing_id
), cur as (
  -- Out-of-stock days after the last in-stock day (the current stretch), and rank drops on those days.
  select d.listing_id,
    (d.last_in_stock_day is null or d.last_in_stock_day < d.history_through) as offline_now,
    count(k.day) filter (where not k.in_stock) as current_oos_days,
    sum(k.sales_rank_drops) as current_stretch_rank_drops
  from d
  left join k on k.listing_id = d.listing_id and k.day > coalesce(d.last_in_stock_day, d.history_from - 1)
  group by d.listing_id, d.last_in_stock_day, d.history_through
), b as (
  select pop.*, ss.snapshot_date, ss.est_monthly_units, ss.est_monthly_revenue, ss.ttm_revenue, ss.prev_12m_revenue,
    d.history_from, d.history_through, d.last_in_stock_day, d.keepa_checked_at,
    d.observed_days_30, d.in_stock_days_30, d.oos_days_30, d.no_buy_box_days_30,
    d.observed_days_90, d.oos_days_90, d.no_buy_box_days_90,
    d.observed_days_365, d.in_stock_days_365, d.oos_days_365, d.no_buy_box_days_365,
    cur.offline_now, cur.current_oos_days, cur.current_stretch_rank_drops,
    case
      when ss.ttm_revenue > 0 and d.in_stock_days_365 >= 30 then 'smartscout_ttm'
      when ss.est_monthly_revenue > 0 and d.in_stock_days_30 >= 7 then 'smartscout_30d'
    end as baseline_method,
    case
      when ss.ttm_revenue > 0 and d.in_stock_days_365 >= 30 then ss.ttm_revenue / d.in_stock_days_365
      when ss.est_monthly_revenue > 0 and d.in_stock_days_30 >= 7 then ss.est_monthly_revenue / d.in_stock_days_30
    end as baseline_daily_revenue
  from pop
  left join ss on ss.tenant_id = pop.tenant_id and ss.asin = pop.asin
  left join d on d.listing_id = pop.listing_id
  left join cur on cur.listing_id = pop.listing_id
)
select t.client_key,
  b.asin::varchar as asin,
  b.title,
  b.is_bundle,
  null::numeric(10,2) as current_price,
  b.featured_offer_state,
  b.featured_offer_checked_at,
  b.history_from,
  b.history_through,
  b.last_in_stock_day,
  b.offline_now,
  b.current_oos_days,
  b.observed_days_30, b.in_stock_days_30, b.oos_days_30, b.no_buy_box_days_30,
  b.observed_days_90, b.oos_days_90, b.no_buy_box_days_90,
  b.observed_days_365, b.in_stock_days_365, b.oos_days_365, b.no_buy_box_days_365,
  -- Activity signal only. Never dollars.
  b.current_stretch_rank_drops,
  null::integer as sales_rank_current, null::integer as sales_rank_drops_30, null::integer as sales_rank_drops_90,
  -- Sales inputs and their provenance.
  b.snapshot_date as smartscout_snapshot_date,
  b.est_monthly_units as smartscout_monthly_units,
  b.est_monthly_revenue as smartscout_monthly_revenue,
  b.ttm_revenue as smartscout_ttm_revenue,
  b.prev_12m_revenue as smartscout_prev_12m_revenue,
  case when b.baseline_method is not null then 'smartscout' end as revenue_source,
  b.baseline_method,
  case when b.baseline_method is not null then 'USD' end as currency,
  case b.baseline_method
    when 'smartscout_ttm' then (b.snapshot_date - interval '12 months')::date
    when 'smartscout_30d' then b.snapshot_date - 30
  end as revenue_window_start,
  case when b.baseline_method is not null then b.snapshot_date end as revenue_window_end,
  case b.baseline_method
    when 'smartscout_ttm' then b.in_stock_days_365
    when 'smartscout_30d' then b.in_stock_days_30
  end as in_stock_days_used,
  round(b.baseline_daily_revenue, 2) as baseline_daily_revenue,
  round(b.baseline_daily_revenue * b.oos_days_30, 2) as est_lost_revenue_oos_30,
  round(b.baseline_daily_revenue * b.oos_days_90, 2) as est_lost_revenue_oos_90,
  round(b.baseline_daily_revenue * b.oos_days_365, 2) as est_lost_revenue_oos_365,
  case when b.baseline_method is not null then 'Analyst estimate' end as estimate_label,
  -- Why a listing is awaiting inputs. NULL when it has a sales rate.
  case
    when b.baseline_method is not null then null
    when b.history_through is null then 'no_keepa_history'
    when b.snapshot_date is null then 'no_sales_source'
    when coalesce(b.ttm_revenue, 0) <= 0 and coalesce(b.est_monthly_revenue, 0) <= 0 then 'smartscout_reports_no_sales'
    else 'too_few_in_stock_days'
  end as awaiting_inputs_reason,
  b.keepa_checked_at
from b
join core.tenant t on t.id = b.tenant_id;

comment on view core_read.canvas_listing_sales_loss_v2 is
  'Analyst estimate. Missed Amazon sales per listing for the last 30, 90 and 365 days (core: Keepa daily readings, SmartScout core.market_estimate). Same columns as canvas_listing_sales_loss_v2 with client_key first. current_price and the Keepa-stats columns (sales_rank_current, sales_rank_drops_30/90) are null: core has no catalog price or Keepa stats yet.';

create view core_read.canvas_listing_offer_state_v2 with (security_invoker = true) as
with days as (
  select tenant_id, asin, day, sales_rank_drops,
    case when not in_stock then 'out_of_stock' when not has_buy_box then 'no_buy_box' else 'in_stock' end as state
  from core_read._amazon_stock_day
), latest as (
  select tenant_id, asin, max(day) as history_through from days group by tenant_id, asin
), grouped as (
  -- Consecutive days in one state share a group. A missing Keepa day breaks the run.
  select tenant_id, asin, day, state, sales_rank_drops,
    day - (row_number() over (partition by tenant_id, asin, state order by day))::int as grp
  from days
)
select t.client_key,
  g.asin,
  g.state,
  min(g.day) as start_day,
  max(g.day) as end_day,
  count(*)::int as days,
  max(g.day) = l.history_through as ongoing,
  sum(g.sales_rank_drops)::int as rank_drops_activity,
  'Keepa (Amazon.com)'::text as source
from grouped g
join latest l on l.tenant_id = g.tenant_id and l.asin = g.asin
join core.tenant t on t.id = g.tenant_id
where g.state <> 'in_stock'
group by t.client_key, g.tenant_id, g.asin, g.state, g.grp, l.history_through;

comment on view core_read.canvas_listing_offer_state_v2 is
  'Keepa (Amazon.com) daily history from core. One row per stretch of consecutive days a listing was out of stock or had no Buy Box, last 365 days, same population as core_read.canvas_listing_sales_loss_v2. rank_drops_activity is an activity signal, never dollars.';

do $$
declare v text;
begin
  foreach v in array array['_amazon_stock_day', 'canvas_listing_sales_loss_v2', 'canvas_listing_offer_state_v2'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;
