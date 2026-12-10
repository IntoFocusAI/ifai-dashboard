import { formatLastCheckDay, type PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { formatInt, formatPct } from "@/lib/fender-canvas/format";
import type { CanvasSpecMissingRow } from "@/lib/fender-canvas/types";
import { competitorFillPct, type AmazonFieldList, type AmazonRequiredField } from "@/lib/findability/amazon-field-lists";
import { noListNames, type NoListGroup, type RequiredFieldSummary } from "@/lib/findability/required-field-coverage";

/**
 * Amazon Specs required fields by Amazon product type (D-05, decision 221). The required list is the
 * list for the listing's product type in public.amazon_required_fields; the spec check stores what
 * the page fills for every field on it. Listings whose product type has no list read Not available*
 * and never use another list or count as complete.
 */

export type JudgedRequiredField = AmazonRequiredField & {
  /** Judged listings of the type without this field. */
  missing: number;
};

export type ProductTypeCoverage = {
  list: AmazonFieldList;
  /** Checked listings of this product type. */
  listings: number;
  /** Listings judged against the list. */
  judged: number;
  /** Listings of the type not yet read against the list. */
  notCaptured: number;
  /** Judged listings with every listed field filled. */
  complete: number;
  fields: JudgedRequiredField[];
};

export type ProductTypeSplit = {
  coverage: ProductTypeCoverage[];
  /** Checked listings whose product type has no list, by product type. */
  noList: NoListGroup[];
};

/** Group the D-05 judgments by product type, largest first. */
export function requiredFieldsByProductType(summary: RequiredFieldSummary): ProductTypeSplit {
  const byType = new Map<string, ProductTypeCoverage>();
  for (const judgment of summary.byAsin.values()) {
    if (judgment.kind === "no_list" || judgment.kind === "not_judged") continue;
    const list = judgment.list;
    const entry =
      byType.get(list.productType) ??
      ({
        list,
        listings: 0,
        judged: 0,
        notCaptured: 0,
        complete: 0,
        fields: list.fields.map((field) => ({ ...field, missing: 0 })),
      } satisfies ProductTypeCoverage);
    entry.listings += 1;
    if (judgment.kind === "not_captured") entry.notCaptured += 1;
    else {
      entry.judged += 1;
      if (judgment.missing.length === 0) entry.complete += 1;
      for (const field of judgment.missing) {
        const counted = entry.fields.find((f) => f.field === field.field);
        if (counted) counted.missing += 1;
      }
    }
    byType.set(list.productType, entry);
  }
  const coverage = [...byType.values()].sort(
    (a, b) => b.listings - a.listings || a.list.productType.localeCompare(b.list.productType),
  );
  return { coverage, noList: summary.noList };
}

function listingNoun(count: number): string {
  return count === 1 ? "listing" : "listings";
}

/** "guitars (1,031 listings)". */
export function productTypeListingLabel(coverage: ProductTypeCoverage): string {
  return `${coverage.list.label} (${formatInt(coverage.listings)} ${listingNoun(coverage.listings)})`;
}

/** "17 required fields, 412 of 1,020 complete". */
export function productTypeCoverageLabel(coverage: ProductTypeCoverage): string {
  return `${formatInt(coverage.list.fields.length)} required fields, ${formatInt(coverage.complete)} of ${formatInt(coverage.judged)} complete`;
}

/** Tooltip on the Not available* mark for listings whose product type has no list. */
export function noListTooltip(groups: readonly NoListGroup[]): string {
  return `There is no required field list for ${noListNames(groups)} yet, so specs complete is not judged for these listings. They are not counted as complete and do not use another list.`;
}

function sourceLine(list: AmazonFieldList): string {
  const day = list.sourceDate ? (formatLastCheckDay(`${list.sourceDate}T12:00:00Z`) ?? list.sourceDate) : null;
  return `Required list: every field filled on at least 30% of ${formatInt(list.sampled)} best-selling ${list.label} listings from other brands on Amazon${day ? `, read ${day}` : ""}.`;
}

/** Tooltip on the product type: listings missing each field, then where the list comes from. */
export function productTypeRequiredTooltip(coverage: ProductTypeCoverage): string {
  const { list, judged } = coverage;
  const fields = coverage.fields
    .map(
      (field) =>
        `${field.label} missing on ${formatInt(field.missing)} of ${formatInt(judged)} (competitors ${formatPct(competitorFillPct(list, field))})`,
    )
    .join("; ");
  const lead =
    judged > 0
      ? `${formatInt(judged - coverage.complete)} of ${formatInt(judged)} ${list.label} ${listingNoun(judged)} miss at least one required field. ${fields}.`
      : `No ${list.label} listing has been read against this list yet.`;
  return `${lead}\n${sourceLine(list)}`;
}

/** The X-25 partial figure: listings of the type not yet read against the list. */
export function productTypeCoveragePartial(coverage: ProductTypeCoverage): PartialFigure | null {
  if (coverage.notCaptured === 0) return null;
  return {
    reason: "coverage",
    missing: `${formatInt(coverage.notCaptured)} ${coverage.list.label} ${listingNoun(coverage.notCaptured)} ${coverage.notCaptured === 1 ? "has" : "have"} not been read against this list yet; the spec check reaches them on its regular schedule`,
    coverage: `${formatInt(coverage.judged)} of ${formatInt(coverage.listings)} ${listingNoun(coverage.listings)}`,
    source: "canvas_spec_readiness",
  };
}

/** Top missing Amazon fields on the required lists, as the missing-field rows the tab lists. */
export function requiredMissingFieldRows(summary: RequiredFieldSummary): CanvasSpecMissingRow[] {
  const counts = new Map<string, number>();
  for (const judgment of summary.byAsin.values()) {
    if (judgment.kind !== "judged") continue;
    for (const field of judgment.missing) counts.set(field.field, (counts.get(field.field) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([field, count]) => ({ field, sku_count: count, source: "amazon" }));
}
