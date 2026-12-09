-- ledlenser.canvas_price_match_checks (view) — live definition snapshot, do not apply
--   asin: character varying(12)
--   check_id: bigint
--   searched_at: timestamp with time zone
--   last_attempt_at: timestamp with time zone
--   last_attempt_status: text
--   search_benchmark_cents: integer
--   current_benchmark_cents: integer
--   benchmark_changed: boolean
--   provider: text
--   query_type: text
--   result_count: integer
--   exact_count: integer
--   kept_count: integer
--   different_count: integer
CREATE OR REPLACE VIEW ledlenser.canvas_price_match_checks AS
 WITH latest AS (
         SELECT DISTINCT ON (price_match_checks.asin) price_match_checks.id,
            price_match_checks.asin,
            price_match_checks.searched_at,
            price_match_checks.run_id,
            price_match_checks.collector,
            price_match_checks.benchmark_cents,
            price_match_checks.provider,
            price_match_checks.query_type,
            price_match_checks.query,
            price_match_checks.status,
            price_match_checks.result_count,
            price_match_checks.exact_count,
            price_match_checks.kept_count,
            price_match_checks.different_count,
            price_match_checks.error
           FROM ledlenser_private.price_match_checks
          WHERE price_match_checks.status = 'searched'::text
          ORDER BY price_match_checks.asin, price_match_checks.searched_at DESC, price_match_checks.id DESC
        ), attempts AS (
         SELECT DISTINCT ON (price_match_checks.asin) price_match_checks.asin,
            price_match_checks.searched_at AS last_attempt_at,
            price_match_checks.status AS last_attempt_status
           FROM ledlenser_private.price_match_checks
          ORDER BY price_match_checks.asin, price_match_checks.searched_at DESC, price_match_checks.id DESC
        )
 SELECT a.asin,
    l.id AS check_id,
    l.searched_at,
    a.last_attempt_at,
    a.last_attempt_status,
    l.benchmark_cents AS search_benchmark_cents,
    b.competitive_price_threshold_cents AS current_benchmark_cents,
    COALESCE(l.benchmark_cents IS DISTINCT FROM b.competitive_price_threshold_cents, false) AND l.id IS NOT NULL AS benchmark_changed,
    l.provider,
    l.query_type,
    l.result_count,
    l.exact_count,
    l.kept_count,
    l.different_count
   FROM attempts a
     LEFT JOIN latest l ON l.asin::text = a.asin::text
     LEFT JOIN LATERAL ( SELECT m.competitive_price_threshold_cents
           FROM ledlenser.retail_buybox_map m
          WHERE m.asin::text = a.asin::text
          ORDER BY m.updated_at DESC
         LIMIT 1) b ON true;
