// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/d05-field-lists.test.ts
//
// D-05 (decision 221, Brian Magazu, 8 Dec 2026): Specs Complete, Amazon attribute completeness and the
// Amazon Specs tab count each listing against the list for its Amazon product type in
// public.amazon_required_fields. A listing with no list for its type reads Not available*.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadAmazonProductTypes } from "../lib/findability/amazon-product-types.ts";
import { fieldListsFromRows, loadAmazonFieldLists } from "../lib/findability/amazon-field-lists.ts";
import {
  listingRequiredFields,
  requiredFieldPct,
  requiredFieldsPartial,
  requiredFieldSummary,
} from "../lib/findability/required-field-coverage.ts";
import {
  noListTooltip,
  productTypeCoverageLabel,
  productTypeCoveragePartial,
  requiredFieldsByProductType,
  requiredMissingFieldRows,
} from "../lib/findability/product-type-required-fields.ts";
import { withRequiredFieldTotals } from "../lib/fender-canvas/required-field-metrics.ts";
import { storedAmazonSpecGaps } from "../lib/fender-canvas/portfolio-retail.ts";
import { failedMetricsRow, readFailure } from "../lib/fender-canvas/canvas-reads.ts";
import type { CanvasBundle, CanvasMetricsRow } from "../lib/fender-canvas/types.ts";
import { d05Capture, requiredInputs, TEST_LIST_ROWS, TEST_LISTS } from "./fixtures/d05-required.ts";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

const checked = (asin: string, d05?: unknown) => ({ asin, amazon_checked: true, d05 });

test("the lists come from the table rows, most-filled first, one per product type", () => {
  const lists = fieldListsFromRows([...TEST_LIST_ROWS].reverse());
  assert.deepEqual([...lists.keys()].sort(), ["FLASHLIGHT", "GUITARS"]);
  assert.deepEqual(lists.get("GUITARS")!.fields.map((field) => field.field), ["neck_material_type", "fretboard_material_type", "color"]);
  assert.deepEqual(lists.get("FLASHLIGHT")!.fields[0].alsoCounts, ["light_output_maximum"]);
  assert.equal(lists.get("GUITARS")!.label, "guitars");
});

test("no list is kept by hand in the code", () => {
  const source = read("lib/findability/amazon-field-lists.ts");
  assert.doesNotMatch(source, /AMAZON_FIELD_LISTS\b|AMAZON_NO_LIST_PRODUCT_TYPES|back_material_type|white_brightness/);
  assert.match(source, /amazon_required_fields/);
  assert.ok(!existsSync(join(root, "lib/findability/required-spec-fields.ts")), "the top-10-by-fill-rate fallback is gone");
});

test("a listing is judged on its list: filled, missing, and either id of a two-id field", () => {
  const judged = listingRequiredFields(checked("A", d05Capture("GUITARS", ["color"])), "GUITARS", TEST_LISTS);
  assert.equal(judged.kind, "judged");
  assert.deepEqual(judged.kind === "judged" ? judged.missing.map((field) => field.field) : null, ["neck_material_type", "fretboard_material_type"]);
  const lumens = listingRequiredFields(checked("B", d05Capture("FLASHLIGHT", ["light_output_maximum", "runtime"])), "FLASHLIGHT", TEST_LISTS);
  assert.equal(lumens.kind === "judged" ? lumens.found : null, 2);
  // The slim columns the headline figures read give the same answer.
  const slim = listingRequiredFields(
    { asin: "A", amazon_checked: true, d05_type: "GUITARS", d05_missing: ["neck_material_type", "fretboard_material_type"], d05_expected: 3 },
    undefined,
    TEST_LISTS,
    false,
  );
  assert.equal(slim.kind === "judged" ? slim.found : null, 1);
});

test("no list for the type reads no_list; a listed type not yet read reads not_captured; a capture of another list is not judged", () => {
  assert.deepEqual(listingRequiredFields(checked("A"), "ELECTRIC_LANTERN", TEST_LISTS), { kind: "no_list", productType: "ELECTRIC_LANTERN" });
  assert.deepEqual(listingRequiredFields(checked("A"), undefined, TEST_LISTS), { kind: "no_list", productType: null });
  assert.equal(listingRequiredFields(checked("A"), "GUITARS", TEST_LISTS).kind, "not_captured");
  assert.equal(listingRequiredFields(checked("A"), "GUITARS", TEST_LISTS, false).kind, "not_judged");
  // Captured against a longer list than today's: not judged on today's list.
  const stale = { asin: "A", amazon_checked: true, d05_type: "GUITARS", d05_missing: [], d05_expected: 17 };
  assert.equal(listingRequiredFields(stale, "GUITARS", TEST_LISTS).kind, "not_captured");
  // The old 13-field keys under amazon_spec_values do not count.
  const old = { asin: "A", amazon_checked: true, amazon_spec_values: { color: "Black", neck_material_type: "Maple" } };
  assert.equal(listingRequiredFields(old, "GUITARS", TEST_LISTS).kind, "not_captured");
});

test("the summary counts judged listings only, and the asterisk names every listing left out", () => {
  const rows = [
    checked("A", d05Capture("GUITARS", ["neck_material_type", "fretboard_material_type", "color"])),
    checked("B", d05Capture("GUITARS", ["color"])),
    checked("C", d05Capture("FLASHLIGHT", ["white_brightness"])),
    checked("D"),
    checked("E"),
    checked("F"),
    { asin: "G", amazon_checked: false },
  ];
  const summary = requiredFieldSummary(rows, requiredInputs({ A: "GUITARS", B: "GUITARS", C: "FLASHLIGHT", D: "ELECTRIC_LANTERN", E: "GUITARS" }));
  assert.equal(summary.checked, 6);
  assert.equal(summary.judged, 3);
  assert.equal(summary.complete, 1);
  assert.equal(summary.fieldsFound, 3 + 1 + 1);
  assert.equal(summary.fieldsExpected, 3 + 3 + 2);
  assert.equal(requiredFieldPct(summary), 62.5);
  assert.deepEqual(summary.noList.map((group) => [group.label, group.listings]), [["electric lantern", 1], ["no product type recorded", 1]]);
  assert.equal(summary.notCaptured, 1);
  const partial = requiredFieldsPartial(summary)!;
  assert.equal(partial.reason, "coverage");
  assert.equal(partial.coverage, "3 of 6 checked listings");
  assert.match(partial.missing, /2 checked listings have no required field list .*electric lantern \(1\) and no product type recorded \(1\)/);
  assert.match(partial.missing, /1 checked listing has not been read against/);

  const headline = requiredFieldSummary(rows, { lists: TEST_LISTS, productTypes: null });
  assert.equal(headline.judged, 3);
  assert.equal(headline.notJudged, 3);
  assert.match(requiredFieldsPartial(headline)!.missing, /3 checked listings are not judged/);

  const full = requiredFieldSummary([rows[0]], requiredInputs({ A: "GUITARS" }));
  assert.equal(requiredFieldsPartial(full), null);
  assert.equal(requiredFieldPct(requiredFieldSummary([rows[3]], requiredInputs({ D: "ELECTRIC_LANTERN" }))), null);
});

test("the tab groups by product type, names types with no list, and lists the top missing fields", () => {
  const rows = [
    checked("A", d05Capture("GUITARS", ["color"])),
    checked("B", d05Capture("GUITARS", ["color", "neck_material_type"])),
    checked("C"),
    checked("D"),
  ];
  const summary = requiredFieldSummary(rows, requiredInputs({ A: "GUITARS", B: "GUITARS", C: "GUITARS", D: "ELECTRIC_LIGHT" }));
  const split = requiredFieldsByProductType(summary);
  assert.equal(split.coverage.length, 1);
  const guitars = split.coverage[0];
  assert.equal(guitars.listings, 3);
  assert.equal(guitars.judged, 2);
  assert.equal(productTypeCoverageLabel(guitars), "3 required fields, 0 of 2 complete");
  assert.match(productTypeCoveragePartial(guitars)!.missing, /1 guitars listing has not been read against this list/);
  assert.match(noListTooltip(split.noList), /no required field list for electric light \(1\) yet/);
  assert.deepEqual(requiredMissingFieldRows(summary), [
    { field: "fretboard_material_type", sku_count: 2, source: "amazon" },
    { field: "neck_material_type", sku_count: 1, source: "amazon" },
  ]);
});

test("the bundle carries the D-05 totals on its metrics row, and none when no listing is judged", () => {
  const m = { spec_avg_amazon_pct: 88.1, spec_amazon_fields_found: null, spec_amazon_fields_expected: null, spec_checked: 4 } as unknown as CanvasMetricsRow;
  const bundle = { m, cats: [], engines: [], sov: [], divisions: [], missing: [], fresh: [] } as CanvasBundle;
  const summary = requiredFieldSummary(
    [checked("A", d05Capture("GUITARS", ["color"])), checked("B", d05Capture("FLASHLIGHT", ["runtime", "white_brightness"]))],
    requiredInputs({}),
  );
  const next = withRequiredFieldTotals(bundle, summary);
  assert.equal(next.m.spec_avg_amazon_pct, 60);
  assert.equal(next.m.spec_amazon_fields_found, 3);
  assert.equal(next.m.spec_amazon_fields_expected, 5);
  assert.equal(next.requiredFields, summary);
  const none = withRequiredFieldTotals(bundle, null);
  assert.equal(none.m.spec_avg_amazon_pct, null);
  assert.equal(none.m.spec_amazon_fields_found, null);
  // A failed metrics read stays the all-null row with its failure.
  const failure = readFailure("m", "down");
  const failed = withRequiredFieldTotals({ ...bundle, m: failedMetricsRow(failure), unavailable: { m: failure } }, summary);
  assert.equal(failed.m.spec_avg_amazon_pct, null);
});

test("the list and product type reads fall back to unavailable, never to an empty set", async () => {
  const listClient = (error: { message: string } | null, data: unknown) => ({
    from: () => ({ select: async () => ({ data, error }) }),
  });
  assert.deepEqual(await loadAmazonFieldLists(listClient({ message: "permission denied" }, null)), { phase: "unavailable" });
  const ready = await loadAmazonFieldLists(listClient(null, TEST_LIST_ROWS));
  assert.equal(ready.phase === "ready" ? ready.lists.get("GUITARS")?.fields.length : null, 3);

  const typeClient = (error: { message: string } | null, data: unknown[]) => ({
    from: () => ({
      select: () => ({
        order: () => ({ range: async () => ({ data, count: data.length, error }) }),
      }),
    }),
  });
  assert.deepEqual(await loadAmazonProductTypes(typeClient({ message: "relation does not exist" }, [])), { phase: "unavailable" });
});

test("Amazon Specs reads the lists, shows Not available* for types without one, and keeps no fallback list", () => {
  const line = read("components/v3/live/AmazonSpecsRequiredFields.tsx");
  assert.match(line, /Required fields by Amazon product type: /);
  assert.match(line, /PartialFigureMark/);
  assert.match(line, /READ_NOT_AVAILABLE/);
  assert.doesNotMatch(line, /placeholder|fill rate|requiredSpecListsByCategory/i);
  const cells = read("components/v3/live/AmazonRequiredCells.tsx");
  assert.match(cells, /READ_NOT_AVAILABLE/);
  assert.doesNotMatch(cells, /amazon_completeness_pct|amazon_missing_fields/);
  for (const path of ["components/v3/live/AmazonRequiredCells.tsx", "components/v3/live/AmazonSpecsRequiredFields.tsx"]) {
    // FigureTip and the ifai-term marks are the custom tooltip; no native title on an element.
    assert.doesNotMatch(read(path), /<(span|td|p|div|button)\b[^>]*\stitle=/, `${path} uses the custom tooltip`);
  }
  const metrics = read("lib/canvasData.ts");
  assert.match(metrics, /withRequiredFieldTotals\(/);
  // The headline figures read the lists and the spec check's capture, not the product types (worker 34.1).
  assert.doesNotMatch(read("lib/fender-canvas/required-field-metrics.ts"), /loadAmazonProductTypes|loadRequiredFieldInputs\(/);
});

test("the score's placeholder spec component keeps reading the spec check's stored gaps (SC-01)", () => {
  const rows = [
    { asin: "B000000001", title: "One", amazon_checked: true, amazon_missing_fields: "color; upc" },
    { asin: "B000000002", title: "Two", amazon_checked: true, amazon_missing_fields: "" },
    { asin: "B000000003", title: "Three", amazon_checked: false, amazon_missing_fields: null },
  ];
  assert.deepEqual(storedAmazonSpecGaps(rows), {
    gaps: [{ asin: "B000000001", modelOrTitle: "One", missingFields: ["color", "upc"] }],
    checked: 2,
  });
  assert.equal(storedAmazonSpecGaps(null), null);
  assert.equal(storedAmazonSpecGaps([rows[2]]), null);
  const live = readFileSync(join(root, "lib/fender-canvas/consensus-scores-from-live.ts"), "utf8");
  assert.match(live, /retail\.snapshot\.amazonSpecStored/);
});
