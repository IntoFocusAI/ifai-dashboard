-- Core migration Phase 5b, step 3: featured_offer_checked_at in core_read.canvas_listing_sales_loss_v2 from the latest
-- Featured Offer check (core.listing_offer_check, 20261209155410), as legacy reads the Buy Box map row's check time.
-- Before, the view took it from the latest offer history row (core.offer_observation), which is added only when the
-- offer changes, so ~1,150 listings showed an older check time than legacy.
--
-- ADDITIVE ONLY: create or replace of core_read.canvas_listing_sales_loss_v2, same columns. The check time is joined
-- live (security_invoker: core.listing_offer_check's row-level security applies to the caller); everything else is
-- still read from the hourly core.mv_listing_sales_loss. Falls back to the offer history time when a listing has no
-- check row.
--
-- Applied to prod 9 Dec 2026 16:03 UTC by Claude for Brian Watson (version 20261209160325; shorter header). Right
-- after: Ledlenser 228 of 228 check times equal legacy; Fender 929 of 1,223 equal and 294 newer than legacy (checks
-- since the legacy view's hourly refresh). Fender sales view 32 ms.
--
-- Undo: re-apply the core_read.canvas_listing_sales_loss_v2 definition of 20261209160223_core_read_sales_mv_catalog.sql.

create or replace view core_read.canvas_listing_sales_loss_v2 with (security_invoker = true) as
select m.client_key, m.asin, m.title, m.is_bundle, m.current_price, m.featured_offer_state,
  coalesce(oc.featured_offer_checked_at, m.featured_offer_checked_at) as featured_offer_checked_at,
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
from core.read_listing_sales_loss() m
left join core.listing_offer_check oc on oc.listing_id = m.listing_id;

notify pgrst, 'reload schema';
