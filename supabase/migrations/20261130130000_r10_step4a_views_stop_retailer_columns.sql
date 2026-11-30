-- R-10 step 4a: the read views stop using the old retailer columns (wmt_* / mf_*), and the two
-- triggers that compute wmt_leakage / mf_leakage go. Plan: docs/r10-retailer-rows-plan.md,
-- "Cutover", step 4, approved as written by Brian Magazu on 23 Nov 2026.
--
-- NOT APPLIED; non-additive (ALTERING); Brian Watson applies.
-- It drops and re-creates two existing views (columns removed) and drops two triggers and their
-- functions. No table, column or row is changed or dropped here. The base-table columns stay as a
-- safety copy until 20261130140000 (step 4b).
--
-- Apply only when all of these are true:
--   1. PR 291 (dashboard reads retailer rows) is merged and deployed. The dashboard no longer
--      reads wmt_* / mf_* from canvas_retail_listings.
--   2. Two weeks with both paths matching (plan, step 4). Step 2 went live 23 Nov 2026, so 7 Dec
--      2026 at the earliest. Re-run scripts/r10-parity.ts the day before.
--   3. The collectors have stopped writing wmt_* / mf_* (Toolbelt wrenches, Brian Watson): the
--      Walmart MAP audit for both clients and the Musician's Friend checker. After that the
--      triggers below have nothing to compute.
--   4. Known: sandbox.reload_readings() (daily cron) still copies wmt_* / mf_* into the sandbox.
--      After the collectors stop, those sandbox values go stale; it must move to rows before 4b.
--   5. The R-15 search wrench (r15_price_match_search) selects named columns from
--      canvas_retail_listings; check it reads none of the removed ones.
--
-- What changes
--   public.canvas_retail_listings (Fender) and ledlenser.canvas_retail_listings:
--     * Removed columns: wmt_price, wmt_leakage, wmt_url, wmt_seller, wmt_match_conf,
--       wmt_checked_at, and for Fender also mf_price, mf_leakage, mf_checked_at.
--       Retailer prices are read from canvas_retail_prices.
--     * worst_leakage and is_map_violation are kept, but now computed over every active MAP
--       channel in canvas_retail_prices instead of naming Walmart and Musician's Friend:
--         worst_leakage    = least(Amazon's stored gap, the lowest MAP-channel gap)
--         is_map_violation = either one below zero
--       The dashboard computes these itself since PR 291 (with the first-miss rule); these view
--       columns stay for other readers. They use the latest priced or no_match check, so a
--       first miss reads as "no gap" here, where the dashboard keeps the earlier price.
--     * Every other column, its order, security_invoker and the grants are as before.
--       Read-only test on 30 Nov 2026 (about 55 ms): Ledlenser 40 violations, the same as the
--       column version. Fender 357 against 358, and 3 worst-gap values differ, all listings in
--       their first miss (the columns, like the dashboard, still hold the earlier price). The
--       dashboard's own figures are unaffected. Moving the first-miss rule into
--       canvas_retail_prices would close this; that is a separate view change, not in this file.
--   Triggers dropped (they hard-code the retailers; the views compute the gap from rows):
--     command.fmic_retail_buybox_map  trg_fmic_enforce_channel_leakage, function
--                                     command.fmic_enforce_channel_leakage()
--     ledlenser.retail_buybox_map     retail_buybox_map_channel_leakage, function
--                                     ledlenser.enforce_channel_leakage()
--
-- Not changed here: canvas_metrics (its wmt_* / mf_* counts go in step 4b, with the base
-- columns they read; nothing on screen reads them since PR 291), canvas_retail_prices,
-- canvas_retail_price_history, the history tables and the R-09 duration views (20261130180000).
--
-- Checks after applying
--   1. No retailer columns left in the views:
--        select table_schema, column_name from information_schema.columns
--        where table_name = 'canvas_retail_listings' and (column_name like 'wmt%' or column_name like 'mf%');
--      (0 rows)
--   2. Violation count unchanged from the day before (Fender and Ledlenser):
--        select count(*) filter (where is_map_violation) from public.canvas_retail_listings;
--        select count(*) filter (where is_map_violation) from ledlenser.canvas_retail_listings;
--   3. Grants as before:
--        select relname, relacl from pg_class where relname = 'canvas_retail_listings';
--   4. The MAP tab, Catalog Health MAP Leakage, Explore all listings and Suppressed Listings
--      load for both clients.
--
-- Undo: run the block at the end of this file (commented out). It restores the two views exactly
-- as they were on 30 Nov 2026 and re-creates both triggers. Undo needs the base columns, so it
-- works until step 4b is applied.

begin;

-- Fender -----------------------------------------------------------------------------------------

drop view public.canvas_retail_listings;

create view public.canvas_retail_listings with (security_invoker = true) as
select b.asin,
       b.model_name,
       c.title,
       c.category,
       c.is_bundle,
       c.parent_asin,
       c.product_url,
       b.map_price,
       b.offer_price,
       b.leakage_amount as amz_leakage,
       b.buybox_status,
       b.buybox_winner,
       c.buybox_seller as buybox_seller_id,
       sl.seller_name as buybox_seller_name,
       c.buybox_is_fba,
       c.offer_count_new,
       c.sales_rank,
       c.monthly_sold,
       b.reviews_count,
       b.channels,
       b.bundle_name,
       least(b.leakage_amount, rp.worst_retailer_gap) as worst_leakage,
       (coalesce(b.leakage_amount, 0) < 0 or coalesce(rp.worst_retailer_gap, 0) < 0) as is_map_violation,
       b.updated_at,
       b.competitive_price_threshold_cents,
       b.featured_offer_withheld,
       (b.featured_offer_state = 'withheld'
        and b.competitive_external_price_state = 'present'
        and b.competitive_price_threshold_cents is not null
        and b.competitive_price_threshold_cents > 0
        and b.featured_offer_observed_price_cents is not null
        and b.featured_offer_observed_price_cents > 0
        and b.featured_offer_source = 'keepa'
        and b.featured_offer_checked_at is not null
        and (b.featured_offer_observed_price_cents + coalesce(b.featured_offer_observed_shipping_cents, 0))
            > b.competitive_price_threshold_cents) as competitive_offer_suppressed,
       b.featured_offer_state,
       b.featured_offer_source,
       b.featured_offer_checked_at,
       b.featured_offer_attempted_at,
       b.featured_offer_last_error,
       b.competitive_external_price_state,
       b.featured_offer_observed_price_cents,
       b.featured_offer_observed_shipping_cents,
       b.featured_offer_observed_seller,
       c.extracted_at as catalog_checked_at
from command.fmic_retail_buybox_map b
left join command.fmic_electric_catalog c on c.asin::text = b.asin::text
left join command.fmic_sellers sl on sl.seller_id::text = c.buybox_seller::text
left join (
  select p.asin, min(p.leakage) as worst_retailer_gap
  from public.canvas_retail_prices p
  where p.map_channel and p.active
  group by p.asin
) rp on rp.asin::text = b.asin::text;

revoke all on table public.canvas_retail_listings from public, anon, authenticated, service_role;
grant all on table public.canvas_retail_listings to service_role;
grant select on table public.canvas_retail_listings to authenticated, cursor_schema_reader;

drop trigger trg_fmic_enforce_channel_leakage on command.fmic_retail_buybox_map;
drop function command.fmic_enforce_channel_leakage();

-- Ledlenser --------------------------------------------------------------------------------------

drop view ledlenser.canvas_retail_listings;

create view ledlenser.canvas_retail_listings with (security_invoker = true) as
select b.asin,
       b.model_name,
       c.title,
       c.category,
       c.is_bundle,
       c.parent_asin,
       c.product_url,
       b.map_price,
       b.offer_price,
       b.leakage_amount as amz_leakage,
       b.buybox_status,
       b.buybox_winner,
       c.buybox_seller as buybox_seller_id,
       sl.seller_name as buybox_seller_name,
       c.buybox_is_fba,
       c.offer_count_new,
       c.sales_rank,
       c.monthly_sold,
       b.reviews_count,
       b.channels,
       b.bundle_name,
       least(b.leakage_amount, rp.worst_retailer_gap) as worst_leakage,
       (coalesce(b.leakage_amount, 0) < 0 or coalesce(rp.worst_retailer_gap, 0) < 0) as is_map_violation,
       b.updated_at,
       b.competitive_price_threshold_cents,
       b.featured_offer_withheld,
       (b.featured_offer_state = 'withheld'
        and b.competitive_external_price_state = 'present'
        and b.competitive_price_threshold_cents is not null
        and b.competitive_price_threshold_cents > 0
        and b.featured_offer_observed_price_cents is not null
        and b.featured_offer_observed_price_cents > 0
        and b.featured_offer_source = 'keepa'
        and b.featured_offer_checked_at is not null
        and (b.featured_offer_observed_price_cents + coalesce(b.featured_offer_observed_shipping_cents, 0))
            > b.competitive_price_threshold_cents) as competitive_offer_suppressed,
       b.featured_offer_state,
       b.featured_offer_source,
       b.featured_offer_checked_at,
       b.featured_offer_attempted_at,
       b.featured_offer_last_error,
       b.competitive_external_price_state,
       b.featured_offer_observed_price_cents,
       b.featured_offer_observed_shipping_cents,
       b.featured_offer_observed_seller,
       c.extracted_at as catalog_checked_at
from ledlenser.retail_buybox_map b
left join ledlenser.catalog c on c.asin::text = b.asin::text
left join ledlenser.sellers sl on sl.seller_id::text = c.buybox_seller::text
left join (
  select p.asin, min(p.leakage) as worst_retailer_gap
  from ledlenser.canvas_retail_prices p
  where p.map_channel and p.active
  group by p.asin
) rp on rp.asin::text = b.asin::text;

revoke all on table ledlenser.canvas_retail_listings from public, anon, authenticated, service_role;
grant all on table ledlenser.canvas_retail_listings to service_role;
grant select on table ledlenser.canvas_retail_listings to authenticated;

drop trigger retail_buybox_map_channel_leakage on ledlenser.retail_buybox_map;
drop function ledlenser.enforce_channel_leakage();

commit;

-- Undo (run as the owner; restores 30 Nov 2026) ---------------------------------------------------
--
-- begin;
--
-- create function command.fmic_enforce_channel_leakage() returns trigger
-- language plpgsql set search_path to '' as $f$
-- begin
--   NEW.wmt_leakage := case when NEW.map_price is not null and NEW.wmt_price is not null then round(NEW.wmt_price - NEW.map_price, 2) end;
--   NEW.mf_leakage  := case when NEW.map_price is not null and NEW.mf_price  is not null then round(NEW.mf_price  - NEW.map_price, 2) end;
--   return NEW;
-- end $f$;
-- create trigger trg_fmic_enforce_channel_leakage before insert or update on command.fmic_retail_buybox_map
--   for each row execute function command.fmic_enforce_channel_leakage();
--
-- create function ledlenser.enforce_channel_leakage() returns trigger
-- language plpgsql set search_path to '' as $f$
-- begin
--   NEW.wmt_leakage := case when NEW.map_price is not null and NEW.wmt_price is not null then round(NEW.wmt_price - NEW.map_price, 2) end;
--   return NEW;
-- end $f$;
-- create trigger retail_buybox_map_channel_leakage before insert or update on ledlenser.retail_buybox_map
--   for each row execute function ledlenser.enforce_channel_leakage();
--
-- -- If the collectors wrote wmt_* / mf_* prices while the triggers were gone, recompute the gaps
-- -- (a data write; only if needed):
-- --   update command.fmic_retail_buybox_map set wmt_price = wmt_price, mf_price = mf_price;
-- --   update ledlenser.retail_buybox_map set wmt_price = wmt_price;
--
-- drop view public.canvas_retail_listings;
-- create view public.canvas_retail_listings with (security_invoker = true) as
-- select b.asin, b.model_name, c.title, c.category, c.is_bundle, c.parent_asin, c.product_url,
--        b.map_price, b.offer_price, b.leakage_amount as amz_leakage, b.buybox_status, b.buybox_winner,
--        c.buybox_seller as buybox_seller_id, sl.seller_name as buybox_seller_name, c.buybox_is_fba,
--        c.offer_count_new, c.sales_rank, c.monthly_sold, b.reviews_count, b.channels, b.bundle_name,
--        b.wmt_price, b.wmt_leakage, b.wmt_url, b.wmt_seller, b.wmt_match_conf, b.wmt_checked_at,
--        b.mf_price, b.mf_leakage, b.mf_checked_at,
--        least(b.leakage_amount, b.wmt_leakage, b.mf_leakage) as worst_leakage,
--        (coalesce(b.leakage_amount, 0) < 0 or coalesce(b.wmt_leakage, 0) < 0 or coalesce(b.mf_leakage, 0) < 0) as is_map_violation,
--        b.updated_at, b.competitive_price_threshold_cents, b.featured_offer_withheld,
--        (b.featured_offer_state = 'withheld' and b.competitive_external_price_state = 'present'
--         and b.competitive_price_threshold_cents is not null and b.competitive_price_threshold_cents > 0
--         and b.featured_offer_observed_price_cents is not null and b.featured_offer_observed_price_cents > 0
--         and b.featured_offer_source = 'keepa' and b.featured_offer_checked_at is not null
--         and (b.featured_offer_observed_price_cents + coalesce(b.featured_offer_observed_shipping_cents, 0))
--             > b.competitive_price_threshold_cents) as competitive_offer_suppressed,
--        b.featured_offer_state, b.featured_offer_source, b.featured_offer_checked_at,
--        b.featured_offer_attempted_at, b.featured_offer_last_error, b.competitive_external_price_state,
--        b.featured_offer_observed_price_cents, b.featured_offer_observed_shipping_cents,
--        b.featured_offer_observed_seller, c.extracted_at as catalog_checked_at
-- from command.fmic_retail_buybox_map b
-- left join command.fmic_electric_catalog c on c.asin::text = b.asin::text
-- left join command.fmic_sellers sl on sl.seller_id::text = c.buybox_seller::text;
-- revoke all on table public.canvas_retail_listings from public, anon, authenticated, service_role;
-- grant all on table public.canvas_retail_listings to service_role;
-- grant select on table public.canvas_retail_listings to authenticated, cursor_schema_reader;
--
-- drop view ledlenser.canvas_retail_listings;
-- create view ledlenser.canvas_retail_listings with (security_invoker = true) as
-- select b.asin, b.model_name, c.title, c.category, c.is_bundle, c.parent_asin, c.product_url,
--        b.map_price, b.offer_price, b.leakage_amount as amz_leakage, b.buybox_status, b.buybox_winner,
--        c.buybox_seller as buybox_seller_id, sl.seller_name as buybox_seller_name, c.buybox_is_fba,
--        c.offer_count_new, c.sales_rank, c.monthly_sold, b.reviews_count, b.channels, b.bundle_name,
--        b.wmt_price, b.wmt_leakage, b.wmt_url, b.wmt_seller, b.wmt_match_conf, b.wmt_checked_at,
--        least(b.leakage_amount, b.wmt_leakage) as worst_leakage,
--        (coalesce(b.leakage_amount, 0) < 0 or coalesce(b.wmt_leakage, 0) < 0) as is_map_violation,
--        b.updated_at, b.competitive_price_threshold_cents, b.featured_offer_withheld,
--        (b.featured_offer_state = 'withheld' and b.competitive_external_price_state = 'present'
--         and b.competitive_price_threshold_cents is not null and b.competitive_price_threshold_cents > 0
--         and b.featured_offer_observed_price_cents is not null and b.featured_offer_observed_price_cents > 0
--         and b.featured_offer_source = 'keepa' and b.featured_offer_checked_at is not null
--         and (b.featured_offer_observed_price_cents + coalesce(b.featured_offer_observed_shipping_cents, 0))
--             > b.competitive_price_threshold_cents) as competitive_offer_suppressed,
--        b.featured_offer_state, b.featured_offer_source, b.featured_offer_checked_at,
--        b.featured_offer_attempted_at, b.featured_offer_last_error, b.competitive_external_price_state,
--        b.featured_offer_observed_price_cents, b.featured_offer_observed_shipping_cents,
--        b.featured_offer_observed_seller, c.extracted_at as catalog_checked_at
-- from ledlenser.retail_buybox_map b
-- left join ledlenser.catalog c on c.asin::text = b.asin::text
-- left join ledlenser.sellers sl on sl.seller_id::text = c.buybox_seller::text;
-- revoke all on table ledlenser.canvas_retail_listings from public, anon, authenticated, service_role;
-- grant all on table ledlenser.canvas_retail_listings to service_role;
-- grant select on table ledlenser.canvas_retail_listings to authenticated;
--
-- commit;
