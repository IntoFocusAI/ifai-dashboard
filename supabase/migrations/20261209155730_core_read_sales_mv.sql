-- Core migration Phase 5b (sales and stock): hourly materialized views behind the core_read sales and stock views,
-- and the Keepa stats columns filled from core (docs/core-migration.md, "Gaps found": speed; Keepa stats).
--
-- ADDITIVE ONLY (new materialized views, functions and a pg_cron job; create or replace of two core_read views
-- with the same columns). Changes:
--   - core.mv_amazon_stock_day: the SQL of core_read._amazon_stock_day (latest Keepa reading per Amazon listing
--     and day, last 365 days), materialized. core_read._amazon_stock_day itself is unchanged (live).
--   - core.mv_listing_sales_loss_v2 / core.mv_listing_offer_state_v2: the SQL of the two core_read views,
--     materialized over core.mv_amazon_stock_day, with tenant_id and listing_id. The sales view now also fills
--     sales_rank_current, sales_rank_drops_30 and sales_rank_drops_90 from the latest Keepa stats row per ASIN
--     in core.listing_stat_observation (20261209155444), as legacy joins its keepa_stats table by ASIN.
--     current_price stays null (catalog price not in core yet).
--   - core.refresh_stock_loss_v2(): refreshes the three, in order (concurrently once populated). pg_cron job
--     'core_refresh_stock_loss_v2' runs it hourly at :52, after the legacy refreshes (:37 Fender, :47 Ledlenser).
--   - core.read_listing_sales_loss_v2() / core.read_listing_offer_state_v2(): SECURITY DEFINER readers. A
--     materialized view has no row-level security, so signed-in users get no grant on it; the reader returns only
--     the rows of tenants whose organization the caller may read (command.can_read_organization on
--     core.tenant.org_id, the same test as every core RLS policy), or every row for a backend caller
--     (private.is_backend_caller(): service_role or a direct database session). This is the pattern the legacy
--     views use (private.mv__command__* / private.mv__ledlenser__*), with the tenant taken from each row.
--   - core_read.canvas_listing_sales_loss_v2 / canvas_listing_offer_state_v2: create or replace, same columns,
--     now reading the readers (still security_invoker; anon has no grant on the views or the readers).
-- Freshness: as legacy, figures are as of the last hourly refresh.
--
-- Applied to prod 9 Dec 2026 15:57 UTC by Claude for Brian Watson (version 20261209155730; shorter header and no
-- inline comments in the applied text). On production right after: Fender sales view 21 ms and offer-state view
-- 59 ms (EXPLAIN ANALYZE, was ~4.5 s); a full refresh takes ~9 s; sizes 53 MB / 1.1 MB / 1.4 MB. Parity with the
-- legacy views: Fender 1,223 of 1,223 listings and Ledlenser 216 of 228 with every day count, history, Keepa stats,
-- SmartScout and estimate column equal; offer states Fender 4,193 = 4,193 and Ledlenser 862 = 862, all equal.
--
-- Superseded the same day by 20261209160223_core_read_sales_mv_catalog.sql (catalog price and full population): its
-- materialized views and readers here are no longer read or refreshed and their readers have no grants.
--
-- Undo: re-create the two core_read views from 20261209153236_core_read_sales.sql (create or replace);
--       select cron.unschedule('core_refresh_stock_loss_v2');
--       drop function core.read_listing_offer_state_v2(); drop function core.read_listing_sales_loss_v2();
--       drop function core.refresh_stock_loss_v2();
--       drop materialized view core.mv_listing_offer_state_v2; drop materialized view core.mv_listing_sales_loss_v2;
--       drop materialized view core.mv_amazon_stock_day;

-- ===== Materialized views =====

create materialized view core.mv_amazon_stock_day as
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

create unique index mv_amazon_stock_day_key on core.mv_amazon_stock_day (listing_id, day);
comment on materialized view core.mv_amazon_stock_day is
  'Hourly copy of core_read._amazon_stock_day (refreshed by core.refresh_stock_loss_v2). No RLS: backend only; read through core.read_listing_sales_loss_v2 / read_listing_offer_state_v2.';

create materialized view core.mv_listing_sales_loss_v2 as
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
), ks as (
  -- Keepa stats: the latest reading per ASIN (legacy keeps one row per ASIN).
  select distinct on (s.tenant_id, s.asin) s.tenant_id, s.asin, s.sales_rank_current, s.sales_rank_drops_30,
    s.sales_rank_drops_90
  from core.listing_stat_observation s
  order by s.tenant_id, s.asin, s.observed_at desc, s.id desc
), k as (
  select * from core.mv_amazon_stock_day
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
    ks.sales_rank_current, ks.sales_rank_drops_30, ks.sales_rank_drops_90,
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
  left join ks on ks.tenant_id = pop.tenant_id and ks.asin = pop.asin
  left join d on d.listing_id = pop.listing_id
  left join cur on cur.listing_id = pop.listing_id
)
select b.tenant_id, b.listing_id, t.client_key,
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
  b.sales_rank_current, b.sales_rank_drops_30, b.sales_rank_drops_90,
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

create unique index mv_listing_sales_loss_v2_key on core.mv_listing_sales_loss_v2 (listing_id);
create index mv_listing_sales_loss_v2_tenant on core.mv_listing_sales_loss_v2 (tenant_id);
comment on materialized view core.mv_listing_sales_loss_v2 is
  'Hourly: the core_read.canvas_listing_sales_loss_v2 rows with tenant_id and listing_id. No RLS: backend only; read through core.read_listing_sales_loss_v2().';

create materialized view core.mv_listing_offer_state_v2 as
with days as (
  select tenant_id, listing_id, asin, day, sales_rank_drops,
    case when not in_stock then 'out_of_stock' when not has_buy_box then 'no_buy_box' else 'in_stock' end as state
  from core.mv_amazon_stock_day
), latest as (
  select listing_id, max(day) as history_through from days group by listing_id
), grouped as (
  -- Consecutive days in one state share a group. A missing Keepa day breaks the run.
  select tenant_id, listing_id, asin, day, state, sales_rank_drops,
    day - (row_number() over (partition by listing_id, state order by day))::int as grp
  from days
)
select g.tenant_id, g.listing_id, t.client_key,
  g.asin,
  g.state,
  min(g.day) as start_day,
  max(g.day) as end_day,
  count(*)::int as days,
  max(g.day) = l.history_through as ongoing,
  sum(g.sales_rank_drops)::int as rank_drops_activity,
  'Keepa (Amazon.com)'::text as source
from grouped g
join latest l on l.listing_id = g.listing_id
join core.tenant t on t.id = g.tenant_id
where g.state <> 'in_stock'
group by g.tenant_id, g.listing_id, t.client_key, g.asin, g.state, g.grp, l.history_through;

create unique index mv_listing_offer_state_v2_key on core.mv_listing_offer_state_v2 (listing_id, state, start_day);
create index mv_listing_offer_state_v2_tenant on core.mv_listing_offer_state_v2 (tenant_id);
comment on materialized view core.mv_listing_offer_state_v2 is
  'Hourly: the core_read.canvas_listing_offer_state_v2 rows with tenant_id and listing_id. No RLS: backend only; read through core.read_listing_offer_state_v2().';

revoke all on core.mv_amazon_stock_day, core.mv_listing_sales_loss_v2, core.mv_listing_offer_state_v2
  from public, anon, authenticated, service_role;

-- ===== Refresh =====

create or replace function core.refresh_stock_loss_v2() returns void
language plpgsql set search_path = '' as $$
declare v text;
begin
  -- Order matters: the two figure views read the stock-day view.
  foreach v in array array['mv_amazon_stock_day', 'mv_listing_sales_loss_v2', 'mv_listing_offer_state_v2'] loop
    if (select m.ispopulated from pg_catalog.pg_matviews m where m.schemaname = 'core' and m.matviewname = v) then
      execute format('refresh materialized view concurrently core.%I', v);
    else
      execute format('refresh materialized view core.%I', v);
    end if;
  end loop;
end $$;
revoke all on function core.refresh_stock_loss_v2() from public, anon, authenticated;
grant execute on function core.refresh_stock_loss_v2() to service_role;
comment on function core.refresh_stock_loss_v2() is
  'Refreshes core.mv_amazon_stock_day, then core.mv_listing_sales_loss_v2 and core.mv_listing_offer_state_v2. pg_cron job core_refresh_stock_loss_v2, hourly at :52.';

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('core_refresh_stock_loss_v2', '52 * * * *', 'select core.refresh_stock_loss_v2();');
  end if;
end $$;

-- ===== Member-checked readers =====

create or replace function core.read_listing_sales_loss_v2() returns setof core.mv_listing_sales_loss_v2
language sql stable security definer set search_path = '' as $$
  select m.* from core.mv_listing_sales_loss_v2 m
  where private.is_backend_caller()
     or m.tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id))
$$;

create or replace function core.read_listing_offer_state_v2() returns setof core.mv_listing_offer_state_v2
language sql stable security definer set search_path = '' as $$
  select m.* from core.mv_listing_offer_state_v2 m
  where private.is_backend_caller()
     or m.tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id))
$$;

revoke all on function core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2() from public, anon;
grant execute on function core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2() to authenticated, service_role;
comment on function core.read_listing_sales_loss_v2() is
  'Rows of core.mv_listing_sales_loss_v2 for the tenants whose organization the caller may read (all rows for a backend caller).';
comment on function core.read_listing_offer_state_v2() is
  'Rows of core.mv_listing_offer_state_v2 for the tenants whose organization the caller may read (all rows for a backend caller).';

-- ===== core_read views (same columns) =====

create or replace view core_read.canvas_listing_sales_loss_v2 with (security_invoker = true) as
select m.client_key, m.asin, m.title, m.is_bundle, m.current_price, m.featured_offer_state, m.featured_offer_checked_at,
  m.history_from, m.history_through, m.last_in_stock_day, m.offline_now, m.current_oos_days,
  m.observed_days_30, m.in_stock_days_30, m.oos_days_30, m.no_buy_box_days_30,
  m.observed_days_90, m.oos_days_90, m.no_buy_box_days_90,
  m.observed_days_365, m.in_stock_days_365, m.oos_days_365, m.no_buy_box_days_365,
  m.current_stretch_rank_drops, m.sales_rank_current, m.sales_rank_drops_30, m.sales_rank_drops_90,
  m.smartscout_snapshot_date, m.smartscout_monthly_units, m.smartscout_monthly_revenue, m.smartscout_ttm_revenue,
  m.smartscout_prev_12m_revenue, m.revenue_source, m.baseline_method, m.currency, m.revenue_window_start,
  m.revenue_window_end, m.in_stock_days_used, m.baseline_daily_revenue, m.est_lost_revenue_oos_30,
  m.est_lost_revenue_oos_90, m.est_lost_revenue_oos_365, m.estimate_label, m.awaiting_inputs_reason,
  m.keepa_checked_at
from core.read_listing_sales_loss_v2() m;

comment on view core_read.canvas_listing_sales_loss_v2 is
  'Analyst estimate. Missed Amazon sales per listing for the last 30, 90 and 365 days (core: Keepa daily readings and stats, SmartScout core.market_estimate), as of the last hourly refresh (core.mv_listing_sales_loss_v2). Same columns as canvas_listing_sales_loss_v2 with client_key first. current_price is null: core has no catalog price yet.';

create or replace view core_read.canvas_listing_offer_state_v2 with (security_invoker = true) as
select m.client_key, m.asin, m.state, m.start_day, m.end_day, m.days, m.ongoing, m.rank_drops_activity, m.source
from core.read_listing_offer_state_v2() m;

comment on view core_read.canvas_listing_offer_state_v2 is
  'Keepa (Amazon.com) daily history from core, as of the last hourly refresh (core.mv_listing_offer_state_v2). One row per stretch of consecutive days a listing was out of stock or had no Buy Box, last 365 days, same population as core_read.canvas_listing_sales_loss_v2. rank_drops_activity is an activity signal, never dollars.';

notify pgrst, 'reload schema';
