-- D-02: why a listing did not match a page on the brand's site.
--
-- APPLIED to production 30 Nov 2026 by Brian Watson (SQL editor). Checks: skip tables 0; unchecked context 1,098 / 196; reasons 401 / 106; violation runs 526 / 51; cron job refresh_map_violation_runs present.
--
-- What it changes: adds one new view per client, canvas_spec_findability_reasons, with what the
-- Findability recheck tried for each listing that has no matched page:
--   asin              the Amazon listing
--   tried_pages       browser_outcome as the recheck stored it. Fender (fender_findability_recheck)
--                     stores a trail "<page handle>:<result> | ..."; Ledlenser
--                     (ledlenser_spec_readiness_audit) stores one code such as search_no_results.
--   closest_page_url  resolved_url: the closest page the recheck read but did not accept.
-- Only listings whose latest state is completed_not_found or ambiguous_candidate are included.
-- The dashboard reads it beside canvas_spec_findability (lib/findability/queries.ts) and shows the
-- reason in the Findability Explanation column. If the view is missing the dashboard keeps the
-- stored explanation, so this can be applied before or after the dashboard change ships.
--
-- ADDITIVE: two new views. No existing table, view, column, data or permission is changed.
-- Same security as canvas_spec_findability after 20261123130100_client_data_lockdown: runs as the
-- caller (security_invoker), so the client_read policies on the underlying tables filter rows;
-- SELECT for authenticated only.
--
-- NOT APPLIED. Proposed 30 Nov 2026 on branch watson/d02-findability-todo. The pull request
-- records when it is applied and by whom.
--
-- Undo:
--   DROP VIEW IF EXISTS public.canvas_spec_findability_reasons;
--   DROP VIEW IF EXISTS ledlenser.canvas_spec_findability_reasons;

CREATE VIEW public.canvas_spec_findability_reasons WITH (security_invoker = true) AS
SELECT
  f.asin,
  f.browser_outcome AS tried_pages,
  f.resolved_url AS closest_page_url
FROM command.fmic_spec_findability_current f
WHERE f.findability_state IN ('completed_not_found', 'ambiguous_candidate');

COMMENT ON VIEW public.canvas_spec_findability_reasons IS
  'D-02: what the Fender Findability recheck tried for listings with no matched page. Migration 20261130170000.';

REVOKE ALL ON public.canvas_spec_findability_reasons FROM anon, PUBLIC;
GRANT SELECT ON public.canvas_spec_findability_reasons TO authenticated;

CREATE VIEW ledlenser.canvas_spec_findability_reasons WITH (security_invoker = true) AS
SELECT
  f.asin,
  f.browser_outcome AS tried_pages,
  f.resolved_url AS closest_page_url
FROM ledlenser.spec_findability_current f
WHERE f.findability_state::text IN ('completed_not_found', 'ambiguous_candidate');

COMMENT ON VIEW ledlenser.canvas_spec_findability_reasons IS
  'D-02: what the Ledlenser Findability check tried for listings with no matched page. Migration 20261130170000.';

REVOKE ALL ON ledlenser.canvas_spec_findability_reasons FROM anon, PUBLIC;
GRANT SELECT ON ledlenser.canvas_spec_findability_reasons TO authenticated;

-- Check after applying (counts should equal the No Defensible Page + Ambiguous match counts on
-- the Findability tab, give or take listings outside the dashboard population):
--   select count(*) from public.canvas_spec_findability_reasons;
--   select count(*) from ledlenser.canvas_spec_findability_reasons;
