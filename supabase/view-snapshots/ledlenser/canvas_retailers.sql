-- ledlenser.canvas_retailers (view) — live definition snapshot, do not apply
--   slug: text
--   display_name: text
--   domains: text[]
--   map_channel: boolean
--   active: boolean
--   sort_order: integer
CREATE OR REPLACE VIEW ledlenser.canvas_retailers AS
 SELECT slug,
    display_name,
    domains,
    map_channel,
    active,
    sort_order
   FROM ledlenser.retailers;
