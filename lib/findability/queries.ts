import { findabilityOutcome, type FindabilityRow } from "@/lib/findability/outcomes";
import { newestAttemptAt } from "@/lib/findability/unchecked-reason";
import type { FindabilityRead } from "@/lib/findability/copy";
import { activeClientSettings } from "@/lib/client/active-client";

export const FINDABILITY_COLUMNS = [
  "asin",
  "title",
  "category",
  "product_kind",
  "latest_state",
  "latest_canonical_url",
  "latest_variant_sku",
  "confidence",
  "explanation",
  "source_method",
  "http_status",
  "latest_attempt_at",
  "jsonld_status",
  "counts_as_confirmed",
  "counts_as_finished_search",
  "counts_as_ambiguous",
  "counts_as_unchecked",
  "counts_as_completed_not_found",
  "counts_as_blocked",
  "counts_as_timeout",
  "counts_as_parse_failure",
  "counts_as_unsupported",
  "counts_as_attempted",
  "latest_failure",
  "last_success_url",
  "prior_success_latest_completed_not_found",
].join(",");

/**
 * D-09 context view added by supabase/migrations/20261130160000_findability_unchecked_reasons.sql:
 * the catalog date and the collector's newest skip per listing. Optional; joined by ASIN.
 */
export const UNCHECKED_CONTEXT_VIEW = "canvas_findability_unchecked_context";
export const UNCHECKED_CONTEXT_COLUMNS = "asin,catalog_added_at,latest_skip_reason,latest_skip_detail,latest_skip_at";

type UncheckedContext = Pick<
  FindabilityRow,
  "catalog_added_at" | "latest_skip_reason" | "latest_skip_detail" | "latest_skip_at"
>;

function uncheckedContextMap(rows: unknown[]): Map<string, UncheckedContext> {
  const map = new Map<string, UncheckedContext>();
  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as Record<string, unknown>;
    if (typeof row.asin !== "string" || !row.asin) continue;
    const str = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : null);
    map.set(row.asin, {
      catalog_added_at: str("catalog_added_at"),
      latest_skip_reason: str("latest_skip_reason"),
      latest_skip_detail: str("latest_skip_detail"),
      latest_skip_at: str("latest_skip_at"),
    });
  }
  return map;
}

export const DEALER_BUNDLE_COLUMNS = "asin,is_bundle";

/** Read from canvas_spec_findability_reasons (migration 20261130170000). Optional. */
export const MISMATCH_REASON_COLUMNS = "asin,tried_pages,closest_page_url";

const PAGE = 1000;
const MAX_PAGES = 20;

type ReadResult = PromiseLike<{ data: unknown; error: { message: string } | null }>;

type Ranged = ReadResult & {
  range: (from: number, to: number) => ReadResult;
};

export type FindabilityClient = {
  from: (view: string) => {
    select: (columns: string) => {
      order: (column: string, options?: { ascending?: boolean }) => Ranged;
    };
  };
};

async function readAll(
  client: FindabilityClient,
  view: string,
  columns: string,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE;
    const { data, error } = await client
      .from(view)
      .select(columns)
      .order("asin", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${view}: ${error.message}`);
    const batch = (data ?? []) as unknown[];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  return rows;
}

function asRow(value: unknown): FindabilityRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<FindabilityRow>;
  if (typeof row.asin !== "string" || !row.asin) return null;
  return {
    asin: row.asin,
    title: row.title ?? null,
    category: row.category ?? null,
    product_kind: row.product_kind ?? null,
    latest_state: row.latest_state ?? null,
    latest_canonical_url: row.latest_canonical_url ?? null,
    latest_variant_sku: row.latest_variant_sku ?? null,
    confidence: row.confidence ?? null,
    explanation: row.explanation ?? null,
    source_method: row.source_method ?? null,
    http_status: typeof row.http_status === "number" ? row.http_status : null,
    latest_attempt_at: row.latest_attempt_at ?? null,
    jsonld_status: row.jsonld_status ?? null,
    counts_as_confirmed: row.counts_as_confirmed ?? null,
    counts_as_finished_search: row.counts_as_finished_search ?? null,
    counts_as_ambiguous: row.counts_as_ambiguous ?? null,
    counts_as_unchecked: row.counts_as_unchecked ?? null,
    counts_as_completed_not_found: row.counts_as_completed_not_found ?? null,
    counts_as_blocked: row.counts_as_blocked ?? null,
    counts_as_timeout: row.counts_as_timeout ?? null,
    counts_as_parse_failure: row.counts_as_parse_failure ?? null,
    counts_as_unsupported: row.counts_as_unsupported ?? null,
    counts_as_attempted: typeof row.counts_as_attempted === "boolean" ? row.counts_as_attempted : null,
    latest_failure: row.latest_failure ?? null,
    last_success_url: row.last_success_url ?? null,
    prior_success_latest_completed_not_found: row.prior_success_latest_completed_not_found ?? null,
    ...(typeof row.on_brand_sheet === "boolean" ? { on_brand_sheet: row.on_brand_sheet } : {}),
  };
}

/**
 * Columns for the brand on screen. Only a client with a brand sheet (data_sources.brand_sheet in its
 * settings) has on_brand_sheet in its view.
 */
export function findabilityColumns(): string {
  return activeClientSettings().data_sources.brand_sheet ? `${FINDABILITY_COLUMNS},on_brand_sheet` : FINDABILITY_COLUMNS;
}

function dealerBundleMap(rows: unknown[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as { asin?: unknown; is_bundle?: unknown };
    if (typeof row.asin !== "string" || !row.asin) continue;
    if (typeof row.is_bundle === "boolean") map.set(row.asin, row.is_bundle);
  }
  return map;
}

type MismatchReasonFields = { tried_pages: string | null; closest_page_url: string | null };

function reasonMap(rows: unknown[]): Map<string, MismatchReasonFields> {
  const map = new Map<string, MismatchReasonFields>();
  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as { asin?: unknown; tried_pages?: unknown; closest_page_url?: unknown };
    if (typeof row.asin !== "string" || !row.asin) continue;
    map.set(row.asin, {
      tried_pages: typeof row.tried_pages === "string" ? row.tried_pages : null,
      closest_page_url: typeof row.closest_page_url === "string" ? row.closest_page_url : null,
    });
  }
  return map;
}

/**
 * Reads public.canvas_spec_findability. Dealer-bundle flags are attached from
 * the retail read when that query succeeds. A failed retail read does not
 * drop the official-page rows.
 */
export async function loadFindabilityRead(client: FindabilityClient): Promise<FindabilityRead> {
  try {
    const columns = findabilityColumns();
    let stored: unknown[];
    try {
      stored = await readAll(client, "canvas_spec_findability", columns);
    } catch (error) {
      // A view without the sheet flag still loads; the sheet context is simply not shown.
      if (columns === FINDABILITY_COLUMNS) throw error;
      stored = await readAll(client, "canvas_spec_findability", FINDABILITY_COLUMNS);
    }
    const parsed = stored.map(asRow).filter((row): row is FindabilityRow => row != null);
    const newest = newestAttemptAt(parsed);
    // D-09 context is optional: before its migration is applied the read fails and is skipped.
    let context: Map<string, UncheckedContext> | null = null;
    if (parsed.some((row) => findabilityOutcome(row) === "not_checked")) {
      try {
        context = uncheckedContextMap(await readAll(client, UNCHECKED_CONTEXT_VIEW, UNCHECKED_CONTEXT_COLUMNS));
      } catch {
        context = null;
      }
    }
    const rows = parsed.map((row) => ({ ...row, ...(context?.get(row.asin) ?? {}), newest_check_at: newest }));
    let bundles: Map<string, boolean> | null = null;
    try {
      bundles = dealerBundleMap(await readAll(client, "canvas_retail_listings", DEALER_BUNDLE_COLUMNS));
    } catch {
      bundles = null;
    }
    const withContext = bundles
      ? rows.map((row) => ({
          ...row,
          dealer_bundle: bundles.has(row.asin) ? bundles.get(row.asin)! : null,
        }))
      : rows;
    let reasons: Map<string, MismatchReasonFields> | null = null;
    try {
      reasons = reasonMap(await readAll(client, "canvas_spec_findability_reasons", MISMATCH_REASON_COLUMNS));
    } catch {
      // The reasons view is optional: until it exists each row keeps its stored explanation.
      reasons = null;
    }
    const withReasons = reasons
      ? withContext.map((row) => {
          const reason = reasons.get(row.asin);
          return reason ? { ...row, ...reason } : row;
        })
      : withContext;
    return { phase: "ready", rows: withReasons, dealerBundleLoaded: bundles != null };
  } catch (error) {
    return {
      phase: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
