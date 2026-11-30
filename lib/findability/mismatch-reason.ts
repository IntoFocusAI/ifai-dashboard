/**
 * Why a listing did not match a page on the brand's site (D-02), in plain words.
 *
 * The recheck stores what it tried in browser_outcome. The two clients store it differently:
 * - Fender (fender_findability_recheck): a trail of "<page handle>:<result>" joined by " | ",
 *   for example "american-professional-telecaster:no_variant_match | debut-stratocaster:not_a_product_page".
 * - Ledlenser (ledlenser_spec_readiness_audit): one code, such as "search_no_results".
 * The trail is read from canvas_spec_findability_reasons (migration 20261130120000) as tried_pages.
 * Until that view exists the row keeps its stored explanation.
 */

import { brandSite } from "@/lib/brand-copy";
import { findabilityOutcome, officialHttpUrl, type FindabilityRow } from "@/lib/findability/outcomes";

export type TriedPage = { page: string; result: string };

export type MismatchReason = {
  /** One sentence for the table cell. */
  text: string;
  /** The pages tried and what each showed, for the cell tooltip. Empty when none are stored. */
  detail: string;
};

/** Single-code results (Ledlenser) and the per-page results (Fender), in operator words. */
const CODE_TEXT: Record<string, () => string> = {
  search_no_results: () => `Searching ${brandSite()} for this SKU, UPC and model name returned no products.`,
  search_results_lack_this_sku: () =>
    `Searching ${brandSite()} returned products, but none of them lists this SKU or UPC.`,
  same_model_name_different_sku: () =>
    `${brandSite()} has a page with the same model name, but none of its options lists this SKU or UPC.`,
};

const PAGE_RESULT: Record<string, string> = {
  no_variant_match: "product page, but none of its options has this SKU or barcode",
  not_a_product_page: "no product page at this address",
  read_error: "page did not load",
  blocked: "site blocked the check",
};

/** Parses a Fender trail. A single code (Ledlenser) returns no pages. */
export function parseTriedPages(trail: string | null | undefined): TriedPage[] {
  const text = (trail ?? "").trim();
  if (!text.includes(":")) return [];
  return text
    .split(" | ")
    .map((part) => {
      const at = part.lastIndexOf(":");
      if (at <= 0) return null;
      return { page: part.slice(0, at).trim(), result: part.slice(at + 1).trim() };
    })
    .filter((item): item is TriedPage => item != null && item.page.length > 0);
}

function pageLine(item: TriedPage): string {
  const meaning = PAGE_RESULT[item.result] ?? (item.result.startsWith("matched") ? "matched" : item.result.replaceAll("_", " "));
  return `${item.page}: ${meaning}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Drops sentences that only say what a result is not (AGENTS.md "Let the data speak"). */
function withoutQualifier(text: string): string {
  return text.replace(/\s*This does not prove.*?\.(?=\s|$)/g, "").trim();
}

/**
 * The reason a listing has no matched page. Null for matched or unchecked listings, which
 * have no mismatch to explain.
 */
export function mismatchReason(row: FindabilityRow): MismatchReason | null {
  const outcome = findabilityOutcome(row);
  if (outcome !== "completed_not_found" && outcome !== "ambiguous_candidate") return null;

  const closest = officialHttpUrl(row.closest_page_url);
  const closestLine = closest ? `Closest page: ${closest}` : "";
  const trail = row.tried_pages?.trim() ?? "";
  const code = trail && !trail.includes(":") ? trail : "";
  const pages = parseTriedPages(trail);

  if (code && CODE_TEXT[code]) {
    return { text: CODE_TEXT[code](), detail: closestLine };
  }

  if (pages.length > 0) {
    const near = pages.find((item) => item.result === "no_variant_match");
    const lines = pages.map(pageLine);
    const detail = [`Pages tried on ${brandSite()}:`, ...lines, closestLine].filter(Boolean).join("\n");
    if (near) {
      return {
        text: `The closest ${brandSite()} page (${near.page}) does not list this SKU or barcode among its options.`,
        detail,
      };
    }
    if (pages.every((item) => item.result === "not_a_product_page")) {
      return {
        text: `None of the ${plural(pages.length, "address", "addresses")} tried on ${brandSite()} is a product page.`,
        detail,
      };
    }
    if (pages.some((item) => item.result === "blocked")) {
      return { text: `${brandSite()} blocked part of the check.`, detail };
    }
    return { text: `${plural(pages.length, "page", "pages")} tried on ${brandSite()}; none lists this SKU or barcode.`, detail };
  }

  const stored = withoutQualifier(row.explanation?.trim() ?? "");
  if (stored) return { text: stored, detail: closestLine };
  return null;
}
