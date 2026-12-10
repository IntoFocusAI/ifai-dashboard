-- ledlenser.canvas_listing_catalog_category (view) — live definition snapshot, do not apply
--   asin: text
--   catalog_category: text
--   catalog_group: text
--   catalog_ref: text
--   catalog_name: text
CREATE OR REPLACE VIEW ledlenser.canvas_listing_catalog_category AS
 SELECT c.asin::text AS asin,
    NULLIF(btrim(b.division), ''::text) AS catalog_category,
    NULLIF(btrim(b.category_path), ''::text) AS catalog_group,
    b.sku AS catalog_ref,
    NULLIF(btrim(b.label), ''::text) AS catalog_name
   FROM ledlenser.catalog c
     JOIN ledlenser.brand_catalog b ON b.sku = c.brand_sku;
