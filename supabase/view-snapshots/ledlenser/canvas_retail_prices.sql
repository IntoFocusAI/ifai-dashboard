-- ledlenser.canvas_retail_prices (view) — live definition snapshot, do not apply
--   asin: character varying(12)
--   retailer: text
--   display_name: text
--   map_channel: boolean
--   active: boolean
--   sort_order: integer
--   observed_at: timestamp with time zone
--   last_attempt_at: timestamp with time zone
--   status: text
--   item_cents: integer
--   shipping_cents: integer
--   msrp_cents: integer
--   price: numeric
--   url: text
--   title: text
--   seller: text
--   condition: text
--   match_confidence: numeric(4,3)
--   source: text
--   map_price: numeric(10,2)
--   leakage: numeric
--   is_below_map: boolean
CREATE OR REPLACE VIEW ledlenser.canvas_retail_prices AS
 WITH checks AS (
         SELECT o.id,
            o.asin,
            o.retailer,
            o.domain,
            o.observed_at,
            o.recorded_at,
            o.run_id,
            o.collector,
            o.status,
            o.item_cents,
            o.shipping_cents,
            o.msrp_cents,
            o.url,
            o.title,
            o.seller,
            o.condition,
            o.match_confidence,
            o.source
           FROM ledlenser_private.retail_price_observations o
          WHERE o.retailer IS NOT NULL AND o.source <> 'price_search'::text
        ), latest AS (
         SELECT DISTINCT ON (checks.asin, checks.retailer) checks.id,
            checks.asin,
            checks.retailer,
            checks.domain,
            checks.observed_at,
            checks.recorded_at,
            checks.run_id,
            checks.collector,
            checks.status,
            checks.item_cents,
            checks.shipping_cents,
            checks.msrp_cents,
            checks.url,
            checks.title,
            checks.seller,
            checks.condition,
            checks.match_confidence,
            checks.source
           FROM checks
          WHERE checks.status = ANY (ARRAY['priced'::text, 'no_match'::text])
          ORDER BY checks.asin, checks.retailer, checks.observed_at DESC, checks.id DESC
        ), attempts AS (
         SELECT checks.asin,
            checks.retailer,
            max(checks.observed_at) AS last_attempt_at
           FROM checks
          GROUP BY checks.asin, checks.retailer
        )
 SELECT l.asin,
    l.retailer,
    r.display_name,
    r.map_channel,
    r.active,
    r.sort_order,
    l.observed_at,
    a.last_attempt_at,
    l.status,
    l.item_cents,
    l.shipping_cents,
    l.msrp_cents,
    round(l.item_cents::numeric / 100.0, 2) AS price,
    l.url,
    l.title,
    l.seller,
    l.condition,
    l.match_confidence,
    l.source,
    m.map_price,
        CASE
            WHEN r.map_channel AND l.status = 'priced'::text AND m.map_price IS NOT NULL THEN round(l.item_cents::numeric / 100.0, 2) - m.map_price
            ELSE NULL::numeric
        END AS leakage,
    COALESCE(r.map_channel AND l.status = 'priced'::text AND m.map_price IS NOT NULL AND round(l.item_cents::numeric / 100.0, 2) < m.map_price, false) AS is_below_map
   FROM latest l
     JOIN ledlenser.retailers r ON r.slug = l.retailer
     JOIN attempts a ON a.asin::text = l.asin::text AND a.retailer = l.retailer
     LEFT JOIN LATERAL ( SELECT b.map_price
           FROM ledlenser.retail_buybox_map b
          WHERE b.asin::text = l.asin::text
          ORDER BY b.updated_at DESC
         LIMIT 1) m ON true;
