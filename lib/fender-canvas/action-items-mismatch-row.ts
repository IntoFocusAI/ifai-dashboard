/**
 * The Potentially Miscategorized item (FDD D-12, Brian Magazu, 30 Nov 2026): listings Amazon files
 * under a product type or category that belongs to a different kind of product join the one
 * central ranking as one item, so Priorities, Action Items, the Roadmap and the deck rank it with
 * every other fix. Its count is the Likely plus Possible flags on Amazon Specs, measured on all
 * monitored listings like every listing item. No grade (it ranks with the ungraded items), small
 * effort (a listing fix), and no dollar figure. One template for every client.
 */

import type { PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { formatInt, formatPct, formatRatio } from "@/lib/fender-canvas/format";
import { RECOMMENDED_LABEL, type UnrankedPlanItem } from "@/lib/fender-canvas/roadmap-plan";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import type { MismatchCounts } from "@/lib/findability/listing-catalog-category";

export const MISMATCH_ROW_ID = "signal:category_mismatch";

/** The finding's name on Amazon Specs, its CSV, and the plan item. */
export const MISMATCH_FINDING_NAME = "Potentially Miscategorized";

/** The X-25 asterisk while the brand catalog cannot be read, as the finding on Amazon Specs marks it. */
function titlesOnly(counts: MismatchCounts): PartialFigure | null {
  if (counts.catalogRead) return null;
  return {
    reason: "coverage",
    missing: `The brand's ${counts.catalogName} could not be read, so each product is judged from its listing title only`,
    coverage: `${formatInt(counts.listings)} listings, titles only`,
    source: "canvas_listing_catalog_category",
    effect: "Listings the title does not name are not checked, so the count can be low.",
  };
}

/** The item, or null when the client has no rule file, the read failed, or nothing is flagged. */
export function mismatchPlanItem(counts: MismatchCounts | null | undefined): UnrankedPlanItem | null {
  if (!counts || counts.listings <= 0) return null;
  const flagged = counts.likely + counts.possible;
  if (flagged <= 0) return null;
  const ratio = formatRatio(flagged, counts.listings);
  return {
    id: MISMATCH_ROW_ID,
    kind: "signal",
    label: `${MISMATCH_FINDING_NAME} listings`,
    percent: formatPct((100 * flagged) / counts.listings),
    ratio,
    tone: null,
    statusLabel: RECOMMENDED_LABEL,
    fact: `${formatRatio(counts.likely, counts.listings)} Amazon listings are likely miscategorized, and the dollar estimate covers these ${formatInt(counts.likely)} (${formatInt(counts.possible)} more are possible). Amazon files each one under a product type or category that belongs to a different kind of product.`,
    action: "Refile each listing under its likely right product type and category, starting with the likely ones.",
    needsAction: true,
    noReading: false,
    loading: false,
    partial: titlesOnly(counts),
    open: { spokeId: "specs", tab: "Amazon Specs" },
    siteType: null,
    pages: [],
    evidence: null,
    categories: [],
    // Likely plus Possible flags of the listings checked; a listing fix (S, 21g); no approved dollar line.
    inputs: {
      affected: flagged,
      base: counts.listings,
      unit: "listings",
      monthly: null,
      effort: "S",
      dependsOn: [],
      tier: "action",
    },
  };
}

/** The item from the bundle's D-12 read. */
export function mismatchFromBundle(bundle: CanvasBundle | null): UnrankedPlanItem | null {
  return mismatchPlanItem(bundle?.categoryMismatch);
}
