-- Drop the first sales materialized views, unused since 20261209160223_core_read_sales_mv_catalog.sql rebuilt them
-- with the catalog current price (a materialized view cannot be altered). Nothing read or refreshed them: no view,
-- function or cron job referred to them (checked 9 Dec 2026 16:22 UTC); core.refresh_stock_loss_v2() refreshes only
-- core.mv_listing_stock_day, core.mv_listing_sales_loss and core.mv_listing_offer_state. Frees about 55 MB.
-- Deletes existing objects: approved by Brian Watson, 9 Dec 2026 ("drop them").
-- Applied to prod 9 Dec 2026 16:22 UTC by Claude for Brian Watson (version 20261209162252).
-- Undo: re-apply the materialized views and reader functions from 20261209155730_core_read_sales_mv.sql
--       (core.mv_amazon_stock_day, core.mv_listing_sales_loss_v2, core.mv_listing_offer_state_v2,
--       core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2()) with their grants revoked; the
--       core_read views do not need them.
drop function core.read_listing_sales_loss_v2(), core.read_listing_offer_state_v2();
drop materialized view core.mv_listing_offer_state_v2, core.mv_listing_sales_loss_v2;
drop materialized view core.mv_amazon_stock_day;
