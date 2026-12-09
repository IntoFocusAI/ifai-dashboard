-- Core migration Phase 5: per-client settings the core_read spec views read (20261209153339), so the views hold
-- no brand names: which listings are in scope and where the catalog category comes from.
--
-- Approved by Brian Watson, 9 Dec 2026 ("1. Yes"). Applied to prod 9 Dec 2026 15:41 UTC by Claude (version 20261209154152). DATA CHANGE to existing rows (core.tenant.client_config of
-- fender and ledlenser), keys added, existing keys kept. Re-runnable (jsonb merge).
--   Ledlenser: listing_scope = 'client_brand' (listings on the brand sheet or whose title names one of the
--              client's own brands; replaces the '%led%lenser%' title filter).
--   Fender:    catalog_category_attribute = 'product_subtype', catalog_group_source = 'division'.
--
-- Undo:
--   update core.tenant set client_config = client_config - 'listing_scope' - 'catalog_category_attribute'
--     - 'catalog_group_source', updated_at = now() where client_key in ('fender', 'ledlenser');

update core.tenant t
   set client_config = t.client_config || v.settings, updated_at = now()
  from (values
    ('fender', '{"catalog_category_attribute": "product_subtype", "catalog_group_source": "division"}'::jsonb),
    ('ledlenser', '{"listing_scope": "client_brand"}'::jsonb)
  ) as v (client_key, settings)
 where t.client_key = v.client_key;
