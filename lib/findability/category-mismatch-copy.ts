import type { PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { formatInt } from "@/lib/fender-canvas/format";
import { amazonFieldList } from "@/lib/findability/amazon-field-lists";
import type { CategoryMismatch, MismatchJudgement, PossibleReason } from "@/lib/findability/category-mismatch";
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
};

/** Tooltip on the level: what the level means, and why this row has it. */
export function mismatchLevelTip(flag: Pick<CategoryMismatch, "level" | "possibleReason">): string {
  if (flag.level === "likely") {
    return "The evidence names a clearly better place. This listing is left out of the field list for the type it is filed under.";
  }
  const why = flag.possibleReason ? `${POSSIBLE_TIPS[flag.possibleReason]} ` : "";
  return `${why}Worth a look before refiling. This listing stays judged as filed until it is confirmed.`;
}

/** "13 likely, 18 possible of 1,098 listings". */
export function mismatchCountLabel(flags: readonly Pick<CategoryMismatch, "level">[], listings: number): string {
  const likely = flags.filter((flag) => flag.level === "likely").length;
  return `${formatInt(likely)} likely, ${formatInt(flags.length - likely)} possible of ${formatInt(listings)} listings`;
}

/** The Required fields cell: the list a flagged listing is judged against, or Not available*. */
export function mismatchJudgedLabel(flag: CategoryMismatch, judgement: MismatchJudgement): string {
  if (flag.level !== "likely") {
    const filed = amazonFieldList(flag.currentType);
    return filed ? `Judged on the ${filed.label} list` : "Judged as filed";
  }
  if (judgement.notJudged.has(flag.asin)) return "Not available*";
  const list = amazonFieldList(flag.likelyType);
  return list ? `Judged on the ${list.label} list` : "Not available*";
}

/** Tooltip on the finding title: the rule, in plain words. */
export function mismatchFindingTip(read: MismatchRead): string {
  const sources = read.catalogRead
    ? `the brand's ${read.rules.catalog_name} when it holds the listing, otherwise the listing title`
    : "the listing title";
  return [
    `What each product is comes from ${sources}. A listing is flagged when Amazon files it under a product type or category that belongs to a different kind of product.`,
    "Likely miscategorized: the evidence names a clearly better place. Possibly miscategorized: the evidence leans to another place, but the current filing could still hold the product.",
    "Likely listings are not judged against the field list for the type they are filed under. They are judged against the list for their likely right type, or read Not available* until they are refiled. Possible listings stay judged as filed.",
  ].join("\n");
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

/** Tooltip on Not available* for flagged listings with no approved list for their likely type. */
export function mismatchNotJudgedTip(flags: readonly CategoryMismatch[]): string {
  const types = [...new Set(flags.map((flag) => flag.likelyType))].join(", ");
  const noun = flags.length === 1 ? "This listing is" : `These ${formatInt(flags.length)} listings are`;
  return `${noun} filed under the wrong product type or category, so the field list for that filing does not apply. There is no approved field list yet for the likely right type (${types}), so required fields are judged once the listing is refiled and a list exists.`;
}
