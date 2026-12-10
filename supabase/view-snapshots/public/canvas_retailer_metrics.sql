-- public.canvas_retailer_metrics (view) — live definition snapshot, do not apply
--   retailer: text
--   display_name: text
--   map_channel: boolean
--   active: boolean
--   sort_order: integer
--   checked: bigint
--   priced: bigint
--   leaks: bigint
--   last_observed_at: timestamp with time zone
CREATE OR REPLACE VIEW public.canvas_retailer_metrics AS
 SELECT r.slug AS retailer,
    r.display_name,
    r.map_channel,
    r.active,
    r.sort_order,
    count(p.asin) AS checked,
    count(p.asin) FILTER (WHERE p.status = 'priced'::text) AS priced,
    count(p.asin) FILTER (WHERE p.leakage < 0::numeric) AS leaks,
    max(p.observed_at) AS last_observed_at
   FROM command.retailers r
     LEFT JOIN canvas_retail_prices p ON p.retailer = r.slug
  GROUP BY r.slug, r.display_name, r.map_channel, r.active, r.sort_order;
