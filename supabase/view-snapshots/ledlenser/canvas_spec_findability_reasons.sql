-- ledlenser.canvas_spec_findability_reasons (view) — live definition snapshot, do not apply
--   asin: character varying
--   tried_pages: text
--   closest_page_url: text
CREATE OR REPLACE VIEW ledlenser.canvas_spec_findability_reasons AS
 SELECT asin,
    browser_outcome AS tried_pages,
    resolved_url AS closest_page_url
   FROM ledlenser.spec_findability_current f
  WHERE findability_state::text = ANY (ARRAY['completed_not_found'::text, 'ambiguous_candidate'::text]);
