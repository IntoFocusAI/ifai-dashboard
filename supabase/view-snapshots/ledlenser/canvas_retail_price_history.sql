-- ledlenser.canvas_retail_price_history (view) — live definition snapshot, do not apply
--   id: bigint
--   asin: character varying(12)
--   retailer: text
--   display_name: text
--   map_channel: boolean
--   domain: text
--   observed_at: timestamp with time zone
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
--   collector: text
--   run_id: text
--   current_map_price: numeric(10,2)
--   leakage_vs_current_map: numeric
CREATE OR REPLACE VIEW ledlenser.canvas_retail_price_history AS
 SELECT o.id,
    o.asin,
    o.retailer,
    r.display_name,
    r.map_channel,
    o.domain,
    o.observed_at,
    o.status,
    o.item_cents,
    o.shipping_cents,
    o.msrp_cents,
    round(o.item_cents::numeric / 100.0, 2) AS price,
    o.url,
    o.title,
    o.seller,
    o.condition,
    o.match_confidence,
    o.source,
    o.collector,
    o.run_id,
    m.map_price AS current_map_price,
        CASE
            WHEN r.map_channel AND o.status = 'priced'::text AND m.map_price IS NOT NULL THEN round(o.item_cents::numeric / 100.0, 2) - m.map_price
            ELSE NULL::numeric
        END AS leakage_vs_current_map
   FROM ledlenser_private.retail_price_observations o
     LEFT JOIN ledlenser.retailers r ON r.slug = o.retailer
     LEFT JOIN LATERAL ( SELECT b.map_price
           FROM ledlenser.retail_buybox_map b
          WHERE b.asin::text = o.asin::text
          ORDER BY b.updated_at DESC
         LIMIT 1) m ON true;
