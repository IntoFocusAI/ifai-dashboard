-- Applied to production 30 Nov 2026 by the PM33 agent after Brian Magazu approved (FDD D-12 Evidence).
--
-- Worker 33.3: the client's own catalog category per Amazon listing, for the Amazon Specs
-- category mismatch finding (FDD D-12).
--
-- What it changes
--   Adds two read views. Nothing existing is altered or deleted (additive).
--     public.canvas_listing_catalog_category     Fender: each ASIN in command.fmic_electric_catalog
--       matched to the newest row of the brand's dealer catalog (command.fmic_dealer_catalog), by
--       model number first, then by UPC (leading zeros ignored).
--     ledlenser.canvas_listing_catalog_category  Ledlenser: each ASIN in ledlenser.catalog matched to
--       the brand's product sheet (ledlenser.brand_catalog) by catalog.brand_sku.
--   Columns, the same for every client:
--     asin              the Amazon listing
--     catalog_category  the narrowest category the brand's catalog gives (Fender product_subtype,
--                       for example Necks; Ledlenser division, for example Area Lights)
--     catalog_group     the wider grouping (Fender product_type, for example Guitar and Bass Parts;
--                       Ledlenser category_path, for example Area Lights > AF Series)
--     catalog_ref       the catalog row: Fender model number, Ledlenser SKU
--     catalog_name      the catalog's own product name
--   Only matched listings have a row. Amazon Specs reads the category, compares it with the
--   listing's Amazon product type through the client's rule file (data/amazon-type-rules/), and
--   names the catalog row as evidence. Until this is applied Amazon Specs reads the view as
--   unavailable and uses the listing title only, so nothing breaks on screen.
--   Client isolation (20261123130100): security_invoker = true, so the caller's row policies on
--   the source tables apply; SELECT for authenticated only, nothing for anon or PUBLIC.
--
-- Apply: additive, so it could be applied by an agent after Brian Magazu approved. Applied 30 Nov 2026
-- (see the first line).
--
-- Undo:
--   DROP VIEW IF EXISTS public.canvas_listing_catalog_category;
--   DROP VIEW IF EXISTS ledlenser.canvas_listing_catalog_category;

BEGIN;

CREATE OR REPLACE VIEW public.canvas_listing_catalog_category
WITH (security_invoker = true) AS
WITH dealer AS (
  SELECT DISTINCT ON (d.model_number)
    d.model_number, NULLIF(ltrim(btrim(d.upc), '0'), '') AS upc_key,
    NULLIF(btrim(d.product_subtype), '') AS product_subtype,
    NULLIF(btrim(d.product_type), '') AS product_type,
    NULLIF(btrim(d.model_name), '') AS model_name
  FROM command.fmic_dealer_catalog d
  ORDER BY d.model_number, d.report_date DESC
),
by_upc AS (
  SELECT DISTINCT ON (upc_key) * FROM dealer WHERE upc_key IS NOT NULL ORDER BY upc_key, model_number
)
SELECT c.asin::text AS asin,
  COALESCE(m.product_subtype, u.product_subtype) AS catalog_category,
  COALESCE(m.product_type, u.product_type) AS catalog_group,
  COALESCE(m.model_number, u.model_number)::text AS catalog_ref,
  COALESCE(m.model_name, u.model_name) AS catalog_name
FROM command.fmic_electric_catalog c
LEFT JOIN dealer m ON m.model_number = c.model_number
LEFT JOIN by_upc u ON m.model_number IS NULL AND u.upc_key = NULLIF(ltrim(btrim(c.upc), '0'), '')
WHERE COALESCE(m.model_number, u.model_number) IS NOT NULL;

COMMENT ON VIEW public.canvas_listing_catalog_category IS
  'Fender listings: the dealer catalog category per ASIN (model number, then UPC). Amazon Specs category mismatch (D-12).';

REVOKE ALL ON TABLE public.canvas_listing_catalog_category FROM anon, PUBLIC;
GRANT SELECT ON TABLE public.canvas_listing_catalog_category TO authenticated;
GRANT ALL ON TABLE public.canvas_listing_catalog_category TO service_role;

CREATE OR REPLACE VIEW ledlenser.canvas_listing_catalog_category
WITH (security_invoker = true) AS
SELECT c.asin::text AS asin,
  NULLIF(btrim(b.division), '') AS catalog_category,
  NULLIF(btrim(b.category_path), '') AS catalog_group,
  b.sku::text AS catalog_ref,
  NULLIF(btrim(b.label), '') AS catalog_name
FROM ledlenser.catalog c
JOIN ledlenser.brand_catalog b ON b.sku = c.brand_sku;

COMMENT ON VIEW ledlenser.canvas_listing_catalog_category IS
  'Ledlenser listings: the product sheet division per ASIN (by brand_sku). Amazon Specs category mismatch (D-12).';

REVOKE ALL ON TABLE ledlenser.canvas_listing_catalog_category FROM anon, PUBLIC;
GRANT SELECT ON TABLE ledlenser.canvas_listing_catalog_category TO authenticated;
GRANT ALL ON TABLE ledlenser.canvas_listing_catalog_category TO service_role;

COMMIT;
