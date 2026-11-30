import { specRowsQuery } from "@/lib/canvasData";
import { activeClientKey } from "@/lib/client/active-client";
import { loadFilteredPages } from "@/lib/fender-canvas/full-result-sort";
import type { CanvasSpecReadinessRow } from "@/lib/fender-canvas/types";
import { loadAmazonProductTypes, type AmazonProductTypesRead } from "@/lib/findability/amazon-product-types";
import type { CatalogCategoryRow, CategoryMismatch, ProductKindRules } from "@/lib/findability/category-mismatch";
import { mismatchesWithCatalogPeers } from "@/lib/findability/category-mismatch-peers";
import { kindRulesFor } from "@/lib/findability/category-mismatch-rules";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";

/** The read view (migration 20261130120000_listing_catalog_category_view.sql), one per client schema. */
export const LISTING_CATALOG_CATEGORY_VIEW = "canvas_listing_catalog_category";

const COLUMNS = "asin,catalog_category,catalog_group,catalog_ref,catalog_name";

export type CatalogCategoryRead =
  /** The view is not there or failed: the finding reads titles only. */
  | { phase: "unavailable" }
  | { phase: "ready"; rows: ReadonlyMap<string, CatalogCategoryRow> };

type CatalogClient = {
  from: (view: string) => {
    select: (
      columns: string,
      options: { count: "exact" },
    ) => {
      order: (
        column: string,
        options: { ascending: boolean },
      ) => {
        range: (
          from: number,
          to: number,
        ) => PromiseLike<{ data: unknown; count: number | null; error: { message: string } | null }>;
      };
    };
  };
};

export function catalogCategoryMap(rows: readonly CatalogCategoryRow[]): Map<string, CatalogCategoryRow> {
  const map = new Map<string, CatalogCategoryRow>();
  for (const row of rows) {
    const asin = row.asin?.trim();
    if (asin && !map.has(asin)) map.set(asin, { ...row, asin });
  }
  return map;
}

export async function loadCatalogCategories(client?: CatalogClient): Promise<CatalogCategoryRead> {
  const supabase = client ?? (getCanvasSupabase() as unknown as CatalogClient);
  try {
    const result = await loadFilteredPages(async (page, size) => {
      const read = await supabase
        .from(LISTING_CATALOG_CATEGORY_VIEW)
        .select(COLUMNS, { count: "exact" })
        .order("asin", { ascending: true })
        .range(page * size, page * size + size - 1);
      return { data: (read.data ?? []) as CatalogCategoryRow[], error: read.error, count: read.count };
    });
    if (result.error) return { phase: "unavailable" };
    return { phase: "ready", rows: catalogCategoryMap(result.rows) };
  } catch {
    return { phase: "unavailable" };
  }
}

export type MismatchRead = {
  rules: ProductKindRules;
  flags: CategoryMismatch[];
  /** Listings the rule looked at. */
  listings: number;
  /** False until the catalog view is applied: the rule then reads titles only. */
  catalogRead: boolean;
};

/** The flags for rows already read, or null when the client has no rules or no product types. */
export function mismatchReadFor(
  clientKey: string,
  rows: readonly CanvasSpecReadinessRow[],
  productTypes: AmazonProductTypesRead,
  catalog: CatalogCategoryRead,
): MismatchRead | null {
  const rules = kindRulesFor(clientKey);
  if (!rules || productTypes.phase !== "ready") return null;
  const catalogRows = catalog.phase === "ready" ? catalog.rows : new Map<string, CatalogCategoryRow>();
  return {
    rules,
    flags: mismatchesWithCatalogPeers(rules, rows, productTypes.types, catalogRows),
    listings: rows.length,
    catalogRead: catalog.phase === "ready",
  };
}

/** Every read the finding needs, for the server CSV. */
export async function loadMismatchRead(): Promise<MismatchRead | null | "error"> {
  const [spec, types, catalog] = await Promise.all([
    loadFilteredPages(async (page, size) => {
      const result = await specRowsQuery(page, size);
      return { data: (result.data ?? []) as CanvasSpecReadinessRow[], error: result.error, count: result.count };
    }),
    loadAmazonProductTypes(),
    loadCatalogCategories(),
  ]);
  if (spec.error) return "error";
  return mismatchReadFor(activeClientKey(), spec.rows, types, catalog);
}
