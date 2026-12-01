import type { PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { formatInt } from "@/lib/fender-canvas/format";
import type { CategoryMismatch, PossibleReason } from "@/lib/findability/category-mismatch";
import type { MismatchRead } from "@/lib/findability/listing-catalog-category";

/** "Wrong type", "Wrong category", "Wrong type and category". */
export function mismatchWrongLabel(flag: Pick<CategoryMismatch, "wrong">): string {
  if (flag.wrong === "both") return "Wrong type and category";
  return flag.wrong === "type" ? "Wrong type" : "Wrong category";
}

/** The level shown on each flagged row. */
export function mismatchLevelLabel(flag: Pick<CategoryMismatch, "level">): string {
  return flag.level === "likely" ? "Likely miscategorized" : "Possibly miscategorized";
}

const POSSIBLE_TIPS: Record<PossibleReason, string> = {
  "also-fits": "Amazon accepts the type it is filed under for this kind of product, but another type fits it better.",
  related: "The type it is filed under belongs to a closely related kind of product.",
  "unknown-type": "Only the listing title names the product, and the type it is filed under is not one this check knows.",
  "title-names-both": "The title names two kinds of product, and its Amazon type and category both point to the other one.",
  peers: "Most listings in the same catalog category are filed under another type.",
};

/** Tooltip on the level: what the level means, and why this row has it. */
export function mismatchLevelTip(flag: Pick<CategoryMismatch, "level" | "possibleReason">): string {
  if (flag.level === "likely") {
    return "The evidence names a clearly better place for this listing.";
  }
  const why = flag.possibleReason ? `${POSSIBLE_TIPS[flag.possibleReason]} ` : "";
  return `${why}Worth a look before refiling.`;
}

/** "13 likely, 18 possible of 1,098 listings". */
export function mismatchCountLabel(flags: readonly Pick<CategoryMismatch, "level">[], listings: number): string {
  const likely = flags.filter((flag) => flag.level === "likely").length;
  return `${formatInt(likely)} likely, ${formatInt(flags.length - likely)} possible of ${formatInt(listings)} listings`;
}

/** Tooltip on the finding title: the rule, in plain words. */
export function mismatchFindingTip(read: MismatchRead): string {
  const sources = read.catalogRead
    ? `the brand's ${read.rules.catalog_name} when it holds the listing, otherwise the listing title`
    : "the listing title";
  return [
    `What each product is comes from ${sources}. A listing is flagged when Amazon files it under a product type or category that belongs to a different kind of product.`,
    read.catalogRead
      ? `A listing is also flagged when most listings in its ${read.rules.catalog_name} category are filed under another type.`
      : null,
    "Likely miscategorized: the evidence names a clearly better place. Possibly miscategorized: the evidence leans to another place, but the current filing could still hold the product.",
    "Amazon judges a listing on the field list for the type it is filed under, so flagged listings are judged on that list here too. Refiling moves a listing to the list for its right type.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The X-25 asterisk while the brand catalog cannot be read: the count reads titles only. */
export function mismatchCatalogPartial(read: MismatchRead): PartialFigure | null {
  if (read.catalogRead) return null;
  return {
    reason: "coverage",
    missing: `The brand's ${read.rules.catalog_name} could not be read, so each product is judged from its listing title only`,
    coverage: `${formatInt(read.listings)} listings, titles only`,
    source: "canvas_listing_catalog_category",
    effect: "Listings the title does not name are not checked, so the count can be low.",
  };
}
