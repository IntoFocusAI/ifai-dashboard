/* Core migration Phase 6: the dashboard can read its canvas views from the shared core_read schema
   instead of each client's own schema (data_schema). See docs/core-migration.md, "Phase 6".

   core_read holds one view per canvas view, with the same name and columns, plus a first column
   client_key. Its rows use brand-neutral column names and outcome values for every client, so the
   neutral-name aliasing (column-aliases.ts) applies to Fender too when it reads core_read.

   core_read views follow the viewer's org memberships, so IntoFocus staff see every client's rows.
   Every rerouted request therefore gets client_key=eq.<client>, replacing any client_key filter the
   caller sent, so a page never mixes two brands.

   Only reads (GET, HEAD) of a relation in CORE_READ_RELATIONS are rerouted. Functions (rpc/...),
   tables that are not canvas views (ai_prompts, command.*), and writes go where they went before. */

import { toClientUrl, toDashboardResponse } from "./column-aliases";

export const CORE_READ_SCHEMA = "core_read";

/**
 * Every view in core_read the app may read: the 40 canvas views, read from production on
 * 9 Dec 2026 with
 *   select table_name from information_schema.views
 *   where table_schema = 'core_read' and table_name not like '\_%' order by 1;
 * Views starting with "_" are core_read's helpers; the app never reads them. canvas_set_aside_reasons
 * is not in core_read and stays in public. Add a name here only when the view is in core_read.
 */
export const CORE_READ_RELATIONS: ReadonlySet<string> = new Set([
  "canvas_ai_api_calls",
  "canvas_ai_api_citations",
  "canvas_ai_api_probes",
  "canvas_ai_api_runs",
  "canvas_ai_category",
  "canvas_ai_citations",
  "canvas_ai_current_run",
  "canvas_ai_engine",
  "canvas_ai_error_calls",
  "canvas_ai_history_calls",
  "canvas_ai_history_citations_by_run",
  "canvas_ai_history_probes",
  "canvas_ai_history_runs",
  "canvas_ai_probe_coverage",
  "canvas_ai_probes",
  "canvas_ai_run_history",
  "canvas_ai_simulations",
  "canvas_amazon_product_types",
  "canvas_competitor_sov",
  "canvas_divisions",
  "canvas_findability_unchecked_context",
  "canvas_freshness",
  "canvas_issue_set_asides",
  "canvas_listing_catalog_category",
  "canvas_listing_content",
  "canvas_listing_offer_state_v2",
  "canvas_listing_sales_loss_v2",
  "canvas_metrics",
  "canvas_price_match_checks",
  "canvas_price_matches",
  "canvas_retail_listings",
  "canvas_retail_price_history",
  "canvas_retail_prices",
  "canvas_retailers",
  "canvas_site_types",
  "canvas_spec_findability",
  "canvas_spec_findability_reasons",
  "canvas_spec_missing_fields",
  "canvas_spec_readiness",
  "canvas_withheld_offer_sellers",
]);

const REST = "/rest/v1/";

/** The relation a PostgREST read names ("canvas_metrics"), or null for rpc and non-REST URLs. */
export function restRelation(url: string): string | null {
  const { pathname } = new URL(url);
  const at = pathname.indexOf(REST);
  if (at < 0) return null;
  const name = decodeURIComponent(pathname.slice(at + REST.length)).replace(/\/$/, "");
  if (!name || name.includes("/")) return null;
  return name;
}

/** True when this request should be read from core_read: a GET or HEAD of a core_read view. */
export function isCoreReadRequest(url: string, method: string): boolean {
  const verb = method.toUpperCase();
  if (verb !== "GET" && verb !== "HEAD") return false;
  const relation = restRelation(url);
  return relation !== null && CORE_READ_RELATIONS.has(relation);
}

/**
 * The core_read URL for one read: neutral column names, and exactly one client_key filter, this
 * client's. Any client_key filter the caller sent is dropped first.
 */
export function coreReadUrl(input: string, coreClientKey: string): string {
  const url = new URL(toClientUrl(input));
  url.searchParams.delete("client_key");
  url.searchParams.append("client_key", `eq.${coreClientKey}`);
  return url.toString();
}

function requestParts(input: RequestInfo | URL, init?: RequestInit): { url: string; method: string; headers: Headers } {
  const isRequest = typeof input !== "string" && !(input instanceof URL);
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const method = init?.method ?? (isRequest ? input.method : "GET");
  const headers = new Headers(init?.headers ?? (isRequest ? input.headers : undefined));
  return { url, method, headers };
}

/**
 * fetch for a client reading core_read. Reads of core_read views go to core_read for this client
 * (`coreClientKey`, the client_key core_read uses) with neutral names renamed back to the
 * dashboard's. Every other request goes to the client's own schema as before, through `legacy`
 * (the aliasing fetch for a neutral-named schema, plain fetch otherwise).
 */
export function coreReadFetch(coreClientKey: string, legacy: typeof fetch, base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const { url, method, headers } = requestParts(input, init);
    if (!isCoreReadRequest(url, method)) return legacy(input, init);
    headers.set("Accept-Profile", CORE_READ_SCHEMA);
    headers.delete("Content-Profile");
    const response = await base(coreReadUrl(url, coreClientKey), {
      ...init,
      method,
      headers,
      signal: init?.signal ?? (typeof input === "object" && "signal" in input ? input.signal : undefined),
    });
    return toDashboardResponse(response);
  };
}
