-- public.canvas_withheld_offer_sellers (view) — live definition snapshot, do not apply
--   asin: text
--   seller_ids: text[]
--   seller_names: text[]
--   landed_cents: integer
--   checked_at: timestamp with time zone
--   featured_offer_state: text
--   featured_offer_observed_price_cents: integer
CREATE OR REPLACE VIEW public.canvas_withheld_offer_sellers AS
 SELECT c.asin::text AS asin,
    c.withheld_offer_seller_ids AS seller_ids,
    ARRAY( SELECT NULLIF(btrim(s.seller_name), ''::text) AS "nullif"
           FROM unnest(c.withheld_offer_seller_ids) WITH ORDINALITY u(seller_id, ord)
             LEFT JOIN command.fmic_sellers s ON s.seller_id::text = u.seller_id
          ORDER BY u.ord) AS seller_names,
    c.withheld_offer_landed_cents AS landed_cents,
    c.withheld_offer_checked_at AS checked_at,
    m.featured_offer_state,
    m.featured_offer_observed_price_cents
   FROM command.fmic_electric_catalog c
     LEFT JOIN command.fmic_retail_buybox_map m ON m.asin::text = c.asin::text
  WHERE c.withheld_offer_checked_at IS NOT NULL;
