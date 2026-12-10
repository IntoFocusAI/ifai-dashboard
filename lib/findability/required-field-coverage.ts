import type { PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { formatInt } from "@/lib/fender-canvas/format";
import {
  amazonFieldList,
  loadAmazonFieldLists,
  productTypeKey,
  requiredFieldIds,
  type AmazonFieldList,
  type AmazonFieldLists,
  type AmazonRequiredField,
} from "@/lib/findability/amazon-field-lists";
import { loadAmazonProductTypes } from "@/lib/findability/amazon-product-types";

/**
 * D-05 required-field completeness (decision 221, Brian Magazu, 8 Dec 2026). Each checked Amazon
 * listing is judged against the list for its Amazon product type in public.amazon_required_fields.
 * The spec check (Fender v17, Ledlenser v12) stores what the page fills for that list under
 * amazon_spec_values.d05. A listing whose product type has no list, or that the check has not read
 * against its list yet, is left out of both the numerator and the denominator, and the figure
 * carries the asterisk saying so. With no listing judged, the figure reads Not available*.
 */

/** The key of amazon_spec_values the spec check nests the list result under. */
export const D05_KEY = "d05";

/** What the spec check stores under amazon_spec_values.d05. */
export type D05Capture = {
  product_type?: string;
  expected?: number;
  found?: number;
  missing?: string[];
  /** Field id to the page's value, for every listed id (or alternate id) the page fills. */
  fields?: Record<string, unknown>;
};

/**
 * A spec row. The d05 capture comes nested in amazon_spec_values, selected whole as `d05`, or as the
 * three slim columns REQUIRED_FIELD_SPEC_COLUMNS selects (product type, missing ids, expected count).
 */
export type RequiredFieldSourceRow = {
  asin: string | null;
  amazon_checked?: boolean | null;
  amazon_spec_values?: Record<string, unknown> | null;
  d05?: unknown;
  d05_type?: string | null;
  d05_missing?: unknown;
  d05_expected?: unknown;
};

export type ListingRequiredFields =
  | { kind: "judged"; list: AmazonFieldList; missing: AmazonRequiredField[]; found: number }
  /** No list for the listing's product type, or no product type recorded. */
  | { kind: "no_list"; productType: string | null }
  /** The type has a list, but the check has not read this listing against it yet. */
  | { kind: "not_captured"; list: AmazonFieldList }
  /** Not read against a list, and the product types were not read to say why. */
  | { kind: "not_judged" };

export type NoListGroup = {
  /** Upper case, or null for listings with no product type recorded. */
  productType: string | null;
  /** Plain name, lower case ("electric lantern", "no product type recorded"). */
  label: string;
  listings: number;
};

export type RequiredFieldSummary = {
  /** Amazon-checked listings in the read. */
  checked: number;
  /** Checked listings judged against their product type's list. */
  judged: number;
  /** Judged listings with every listed field filled. */
  complete: number;
  /** Listed fields filled, summed over judged listings. */
  fieldsFound: number;
  /** Listed fields expected, summed over judged listings. */
  fieldsExpected: number;
  /** Checked listings with no list for their product type, by type, largest first. */
  noList: NoListGroup[];
  noListListings: number;
  /** Checked listings of a listed type not yet read against the list. */
  notCaptured: number;
  /** Checked listings not judged, when the product types were not read to say why. */
  notJudged: number;
  /** Each checked listing's judgment, by ASIN. */
  byAsin: ReadonlyMap<string, ListingRequiredFields>;
};

export type RequiredFieldInputs = {
  lists: AmazonFieldLists;
  /**
   * ASIN to Amazon product type. Null on the headline figures, which judge from the spec check's own
   * capture; a listing it did not capture is then "not judged" without the reason.
   */
  productTypes: ReadonlyMap<string, string> | null;
};

export const NO_PRODUCT_TYPE_LABEL = "no product type recorded";

function captureOf(row: RequiredFieldSourceRow): D05Capture | null {
  if (row.d05_type !== undefined || row.d05_missing !== undefined) {
    if (typeof row.d05_type !== "string" || !Array.isArray(row.d05_missing)) return null;
    return { product_type: row.d05_type, missing: row.d05_missing.map(String), expected: Number(row.d05_expected) };
  }
  const raw = row.d05 !== undefined ? row.d05 : row.amazon_spec_values?.[D05_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const capture = raw as D05Capture;
  return typeof capture.product_type === "string" && Array.isArray(capture.missing) ? capture : null;
}

function filledValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

/** The capture read against today's list, or null when it was read against another list. */
function judgeCapture(capture: D05Capture, list: AmazonFieldList): AmazonRequiredField[] | null {
  const flagged = new Set(capture.missing ?? []);
  const listed = new Set(list.fields.map((field) => field.field));
  if ([...flagged].some((id) => !listed.has(id))) return null;
  if (capture.fields && typeof capture.fields === "object") {
    const fields = capture.fields;
    const missing: AmazonRequiredField[] = [];
    for (const field of list.fields) {
      const ids = requiredFieldIds(field);
      if (ids.some((id) => filledValue(fields[id]))) continue;
      // A field the check neither filled nor flagged was not on the list it read.
      if (!ids.some((id) => flagged.has(id))) return null;
      missing.push(field);
    }
    return missing;
  }
  // Slim capture (missing ids and the count only): it must have read a list of the same length.
  if (Number(capture.expected) !== list.fields.length) return null;
  return list.fields.filter((field) => flagged.has(field.field));
}

/**
 * One listing against its product type's list. The spec check's capture names the product type it
 * read; a listing it did not capture is classed by `productType` when the types were read.
 */
export function listingRequiredFields(
  row: RequiredFieldSourceRow,
  productType: string | null | undefined,
  lists: AmazonFieldLists,
  typesRead = true,
): ListingRequiredFields {
  const capture = captureOf(row);
  const capturedList = capture ? amazonFieldList(lists, capture.product_type) : null;
  if (capture && capturedList) {
    const missing = judgeCapture(capture, capturedList);
    if (missing) return { kind: "judged", list: capturedList, missing, found: capturedList.fields.length - missing.length };
    return { kind: "not_captured", list: capturedList };
  }
  if (!typesRead) return { kind: "not_judged" };
  const list = amazonFieldList(lists, productType);
  if (!list) return { kind: "no_list", productType: productTypeKey(productType) };
  return { kind: "not_captured", list };
}

/** "electric lantern" for ELECTRIC_LANTERN. */
export function productTypePlainName(productType: string | null): string {
  return productType ? productType.toLowerCase().replace(/_/g, " ") : NO_PRODUCT_TYPE_LABEL;
}

/** Every Amazon-checked listing judged against its product type's list. */
export function requiredFieldSummary(
  rows: readonly RequiredFieldSourceRow[],
  inputs: RequiredFieldInputs,
): RequiredFieldSummary {
  const byAsin = new Map<string, ListingRequiredFields>();
  const noList = new Map<string, NoListGroup>();
  let checked = 0;
  let judged = 0;
  let complete = 0;
  let fieldsFound = 0;
  let fieldsExpected = 0;
  let notCaptured = 0;
  let notJudged = 0;
  for (const row of rows) {
    if (row.amazon_checked !== true) continue;
    const asin = row.asin?.trim();
    if (!asin) continue;
    checked += 1;
    const judgment = listingRequiredFields(row, inputs.productTypes?.get(asin), inputs.lists, inputs.productTypes != null);
    byAsin.set(asin, judgment);
    if (judgment.kind === "no_list") {
      const key = judgment.productType ?? "";
      const group = noList.get(key) ?? {
        productType: judgment.productType,
        label: productTypePlainName(judgment.productType),
        listings: 0,
      };
      group.listings += 1;
      noList.set(key, group);
    } else if (judgment.kind === "not_captured") {
      notCaptured += 1;
    } else if (judgment.kind === "not_judged") {
      notJudged += 1;
    } else {
      judged += 1;
      fieldsFound += judgment.found;
      fieldsExpected += judgment.list.fields.length;
      if (judgment.missing.length === 0) complete += 1;
    }
  }
  const groups = [...noList.values()].sort((a, b) => b.listings - a.listings || a.label.localeCompare(b.label));
  return {
    checked,
    judged,
    complete,
    fieldsFound,
    fieldsExpected,
    noList: groups,
    noListListings: groups.reduce((sum, group) => sum + group.listings, 0),
    notCaptured,
    notJudged,
    byAsin,
  };
}

function listings(count: number): string {
  return `${formatInt(count)} checked ${count === 1 ? "listing" : "listings"}`;
}

/** "electric lantern (5) and no product type recorded (2)". */
export function noListNames(groups: readonly NoListGroup[]): string {
  const names = groups.map((group) => `${group.label} (${formatInt(group.listings)})`);
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/**
 * The asterisk on a required-field figure: listings with no list for their product type, and
 * listings not yet read against their list, are left out. Null when every checked listing is judged.
 */
export function requiredFieldsPartial(summary: RequiredFieldSummary): PartialFigure | null {
  const lines: string[] = [];
  if (summary.noListListings > 0) {
    lines.push(
      `${listings(summary.noListListings)} ${summary.noListListings === 1 ? "has" : "have"} no required field list for their Amazon product type, so they are not judged: ${noListNames(summary.noList)}`,
    );
  }
  if (summary.notCaptured > 0) {
    lines.push(
      `${listings(summary.notCaptured)} ${summary.notCaptured === 1 ? "has" : "have"} not been read against their product type's list yet; the spec check reaches them on its regular schedule`,
    );
  }
  if (summary.notJudged > 0) {
    lines.push(
      `${listings(summary.notJudged)} ${summary.notJudged === 1 ? "is" : "are"} not judged: the Amazon product type has no required field list, or the spec check has not read the listing against it yet. Amazon Specs names each`,
    );
  }
  if (lines.length === 0) return null;
  return {
    reason: "coverage",
    missing: lines.join("\n"),
    coverage: `${formatInt(summary.judged)} of ${listings(summary.checked)}`,
    source: "amazon_required_fields",
  };
}

/** Listed fields filled, as a share 0 to 100, or null with no judged listing. */
export function requiredFieldPct(summary: RequiredFieldSummary | null | undefined): number | null {
  if (!summary || summary.judged === 0 || summary.fieldsExpected <= 0) return null;
  return Math.round((1000 * summary.fieldsFound) / summary.fieldsExpected) / 10;
}

/** The lists and product types, or null when either read failed (the Amazon Specs tab's detail). */
export async function loadRequiredFieldInputs(
  canvasClient?: Parameters<typeof loadAmazonProductTypes>[0],
): Promise<RequiredFieldInputs | null> {
  const [lists, types] = await Promise.all([loadAmazonFieldLists(), loadAmazonProductTypes(canvasClient)]);
  if (lists.phase !== "ready" || types.phase !== "ready") return null;
  return { lists: lists.lists, productTypes: types.types };
}

/**
 * The lists alone, for the headline figures: they judge from the spec check's capture, so the
 * bundle does not page the product types (worker 34.1 kept those reads off every load).
 */
export async function loadHeadlineRequiredFieldInputs(): Promise<RequiredFieldInputs | null> {
  const lists = await loadAmazonFieldLists();
  return lists.phase === "ready" ? { lists: lists.lists, productTypes: null } : null;
}

/** The slim columns a required-field read selects from canvas_spec_readiness. */
export const REQUIRED_FIELD_SPEC_COLUMNS =
  "asin,amazon_checked,d05_type:amazon_spec_values->d05->>product_type,d05_missing:amazon_spec_values->d05->missing,d05_expected:amazon_spec_values->d05->expected";
