-- public.canvas_listing_catalog_category (view) — live definition snapshot, do not apply
--   asin: text
--   catalog_category: text
--   catalog_group: text
--   catalog_ref: text
--   catalog_name: text
CREATE OR REPLACE VIEW public.canvas_listing_catalog_category AS
 WITH dealer AS (
         SELECT DISTINCT ON (d.model_number) d.model_number,
            NULLIF(ltrim(btrim(d.upc), '0'::text), ''::text) AS upc_key,
            NULLIF(btrim(d.product_subtype), ''::text) AS product_subtype,
            NULLIF(btrim(d.product_type), ''::text) AS product_type,
            NULLIF(btrim(d.model_name), ''::text) AS model_name
           FROM command.fmic_dealer_catalog d
          ORDER BY d.model_number, d.report_date DESC
        ), by_upc AS (
         SELECT DISTINCT ON (dealer.upc_key) dealer.model_number,
            dealer.upc_key,
            dealer.product_subtype,
            dealer.product_type,
            dealer.model_name
           FROM dealer
          WHERE dealer.upc_key IS NOT NULL
          ORDER BY dealer.upc_key, dealer.model_number
        )
 SELECT c.asin::text AS asin,
    COALESCE(m.product_subtype, u.product_subtype) AS catalog_category,
    COALESCE(m.product_type, u.product_type) AS catalog_group,
    COALESCE(m.model_number, u.model_number) AS catalog_ref,
    COALESCE(m.model_name, u.model_name) AS catalog_name
   FROM command.fmic_electric_catalog c
     LEFT JOIN dealer m ON m.model_number = c.model_number::text
     LEFT JOIN by_upc u ON m.model_number IS NULL AND u.upc_key = NULLIF(ltrim(btrim(c.upc::text), '0'::text), ''::text)
  WHERE COALESCE(m.model_number, u.model_number) IS NOT NULL;
