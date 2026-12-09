-- Core migration Phase 5b, step 2: catalog price and the full legacy population in the core_read sales and stock
-- views (after 20261209155410_core_offer_catalog_state put the catalog price in core.listing_catalog_state).
--
-- ADDITIVE ONLY (new materialized views and readers; create or replace of the refresh function, keeping its pg_cron
-- job, and of the two core_read views with the same columns). Changes:
--   - core.mv_listing_stock_day / core.mv_listing_sales_loss / core.mv_listing_offer_state: as the *_v2 materialized
--     views of 20261209155730, with the legacy population (a catalog row with a price, or a Buy Box map row; core:
--     core.listing_catalog_state.current_price_cents > 0, or a Featured Offer reading) and current_price from
--     core.listing_catalog_state (dollars). A listing with a price and no Featured Offer reading has a null
--     featured_offer_state, as in legacy.
--   - core.read_listing_sales_loss() / core.read_listing_offer_state(): the member-checked readers of the new views.
--   - core.refresh_stock_loss_v2(): refreshes the new views (same pg_cron job, hourly at :52).
--   - core_read.canvas_listing_sales_loss_v2 / canvas_listing_offer_state_v2 read the new readers.
-- New objects rather than a redefinition because a materialized view cannot be altered and dropping core objects
-- is not allowed in this work. Left behind, unread and no longer refreshed (backend only, no grants):
-- core.mv_amazon_stock_day, core.mv_listing_sales_loss_v2, core.mv_listing_offer_state_v2 and
-- core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2(); they can be dropped by Brian Watson:
--   drop function core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2();
--   drop materialized view core.mv_listing_offer_state_v2, core.mv_listing_sales_loss_v2, core.mv_amazon_stock_day;
--
-- Applied to prod 9 Dec 2026 16:02 UTC by Claude for Brian Watson (version 20261209160223; shorter header, no inline
-- comments). Parity right after: Fender 1,223 = 1,223 and Ledlenser 228 = 228 listings (the 12 catalog-priced
-- Ledlenser listings are in); current_price, day counts, history, SmartScout and estimate columns equal on every
-- listing; Keepa stats equal except 2 Ledlenser listings re-read after the legacy hourly refresh; offer states
-- Fender 4,193 = 4,193 and Ledlenser 862 = 862, all equal.
--
-- Undo: re-apply the core_read views, readers and refresh function from 20261209155730_core_read_sales_mv.sql
--       (create or replace) and refresh its views; then drop function core.read_listing_sales_loss(),
--       core.read_listing_offer_state(); drop materialized view core.mv_listing_offer_state, core.mv_listing_sales_loss,
--       core.mv_listing_stock_day;

-- ===== Materialized views =====

create materialized view core.mv_listing_stock_day as
with pop as (
  select l.tenant_id, l.id as listing_id, l.external_id as asin
  from core.listing l
  where l.retailer = 'amazon'
    and (exists (select 1 from core.offer_observation o where o.listing_id = l.id)
         or exists (select 1 from core.listing_catalog_state cs where cs.listing_id = l.id and cs.current_price_cents > 0))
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

create unique index mv_listing_stock_day_key on core.mv_listing_stock_day (listing_id, day);
comment on materialized view core.mv_listing_stock_day is
  'Hourly: core_read._amazon_stock_day, plus listings with a catalog price and no Featured Offer reading (refreshed by core.refresh_stock_loss_v2). No RLS: backend only; read through core.read_listing_sales_loss / read_listing_offer_state.';

create materialized view core.mv_listing_sales_loss as
with pop as (
  -- Legacy population: a catalog row with a price, or a Buy Box map row (core: a Featured Offer reading).
  select l.tenant_id, l.id as listing_id, l.external_id as asin, l.title, coalesce(l.is_bundle, false) as is_bundle,
    (cs.current_price_cents / 100.0)::numeric(10,2) as current_price,
    o.detail->>'featured_offer_state' as featured_offer_state,
    (o.detail->>'featured_offer_checked_at')::timestamptz as featured_offer_checked_at
  from core.listing l
  left join core.listing_catalog_state cs on cs.listing_id = l.id
  left join lateral (
    select oo.detail from core.offer_observation oo
    where oo.listing_id = l.id
    order by oo.observed_at desc, oo.id desc limit 1
  ) o on true
  where l.retailer = 'amazon'
    and (o.detail is not null or coalesce(cs.current_price_cents, 0) > 0)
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
  select * from core.mv_listing_stock_day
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
  b.current_price,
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

create unique index mv_listing_sales_loss_key on core.mv_listing_sales_loss (listing_id);
create index mv_listing_sales_loss_tenant on core.mv_listing_sales_loss (tenant_id);
comment on materialized view core.mv_listing_sales_loss is
  'Hourly: the core_read.canvas_listing_sales_loss_v2 rows with tenant_id and listing_id. No RLS: backend only; read through core.read_listing_sales_loss().';

create materialized view core.mv_listing_offer_state as
with days as (
  select tenant_id, listing_id, asin, day, sales_rank_drops,
    case when not in_stock then 'out_of_stock' when not has_buy_box then 'no_buy_box' else 'in_stock' end as state
  from core.mv_listing_stock_day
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

create unique index mv_listing_offer_state_key on core.mv_listing_offer_state (listing_id, state, start_day);
create index mv_listing_offer_state_tenant on core.mv_listing_offer_state (tenant_id);
comment on materialized view core.mv_listing_offer_state is
  'Hourly: the core_read.canvas_listing_offer_state_v2 rows with tenant_id and listing_id. No RLS: backend only; read through core.read_listing_offer_state().';

revoke all on core.mv_listing_stock_day, core.mv_listing_sales_loss, core.mv_listing_offer_state
  from public, anon, authenticated, service_role;

-- ===== Refresh =====

create or replace function core.refresh_stock_loss_v2() returns void
language plpgsql set search_path = '' as $$
declare v text;
begin
  -- Order matters: the two figure views read the stock-day view.
  foreach v in array array['mv_listing_stock_day', 'mv_listing_sales_loss', 'mv_listing_offer_state'] loop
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
  'Refreshes core.mv_listing_stock_day, then core.mv_listing_sales_loss and core.mv_listing_offer_state (since migration core_read_sales_mv_catalog; the first *_v2 materialized views are no longer refreshed). pg_cron job core_refresh_stock_loss_v2, hourly at :52.';


-- ===== Member-checked readers =====

create or replace function core.read_listing_sales_loss() returns setof core.mv_listing_sales_loss
language sql stable security definer set search_path = '' as $$
  select m.* from core.mv_listing_sales_loss m
  where private.is_backend_caller()
     or m.tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id))
$$;

create or replace function core.read_listing_offer_state() returns setof core.mv_listing_offer_state
language sql stable security definer set search_path = '' as $$
  select m.* from core.mv_listing_offer_state m
  where private.is_backend_caller()
     or m.tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id))
$$;

revoke all on function core.read_listing_sales_loss(), core.read_listing_offer_state() from public, anon;
-- The first readers (20261209155730) would serve views that are no longer refreshed: no one may call them now.
revoke all on function core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2()
  from public, anon, authenticated, service_role;
grant execute on function core.read_listing_sales_loss(), core.read_listing_offer_state() to authenticated, service_role;
comment on function core.read_listing_sales_loss() is
  'Rows of core.mv_listing_sales_loss for the tenants whose organization the caller may read (all rows for a backend caller).';
comment on function core.read_listing_offer_state() is
  'Rows of core.mv_listing_offer_state for the tenants whose organization the caller may read (all rows for a backend caller).';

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
from core.read_listing_sales_loss() m;

comment on view core_read.canvas_listing_sales_loss_v2 is
  'Analyst estimate. Missed Amazon sales per listing for the last 30, 90 and 365 days (core: Keepa daily readings and stats, SmartScout core.market_estimate, catalog price), as of the last hourly refresh (core.mv_listing_sales_loss). Same columns as canvas_listing_sales_loss_v2 with client_key first. current_price is the catalog-harvest price (core.listing_catalog_state).';

create or replace view core_read.canvas_listing_offer_state_v2 with (security_invoker = true) as
select m.client_key, m.asin, m.state, m.start_day, m.end_day, m.days, m.ongoing, m.rank_drops_activity, m.source
from core.read_listing_offer_state() m;

comment on view core_read.canvas_listing_offer_state_v2 is
  'Keepa (Amazon.com) daily history from core, as of the last hourly refresh (core.mv_listing_offer_state). One row per stretch of consecutive days a listing was out of stock or had no Buy Box, last 365 days, same population as core_read.canvas_listing_sales_loss_v2. rank_drops_activity is an activity signal, never dollars.';

notify pgrst, 'reload schema';
