-- ledlenser.canvas_price_matches (view) — live definition snapshot, do not apply
--   asin: character varying(12)
--   check_id: bigint
--   searched_at: timestamp with time zone
--   search_benchmark_cents: integer
--   current_benchmark_cents: integer
--   benchmark_changed: boolean
--   retailer: text
--   retailer_name: text
--   domain: text
--   url: text
--   title: text
--   seller: text
--   item_cents: integer
--   shipping_cents: integer
--   landed_cents: integer
--   match_kind: text
--   verdict: text
--   verdict_reason: text
--   verdict_by: text
--   confidence: numeric(4,3)
--   observed_at: timestamp with time zone
CREATE OR REPLACE VIEW ledlenser.canvas_price_matches AS
 SELECT c.asin,
    c.check_id,
    c.searched_at,
    c.search_benchmark_cents,
    c.current_benchmark_cents,
    c.benchmark_changed,
    o.retailer,
    r.display_name AS retailer_name,
    o.domain,
    o.url,
    o.title,
    o.seller,
    o.item_cents,
    o.shipping_cents,
        CASE
            WHEN o.shipping_cents IS NOT NULL THEN o.item_cents + o.shipping_cents
            ELSE NULL::integer
        END AS landed_cents,
    x.match_kind,
    x.verdict,
    x.verdict_reason,
    x.verdict_by,
    x.confidence,
    o.observed_at
   FROM ledlenser.canvas_price_match_checks c
     JOIN ledlenser_private.price_match_results x ON x.check_id = c.check_id
     JOIN ledlenser_private.retail_price_observations o ON o.id = x.observation_id
     LEFT JOIN ledlenser.retailers r ON r.slug = o.retailer;
