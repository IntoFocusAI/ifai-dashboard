// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/map-exposure.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { MapSourceRow } from "../lib/fender-canvas/map-channels.ts";
import {
  ANALYST_ESTIMATE_LABEL,
  AWAITING_INPUTS_LABEL,
  MAP_EXPOSURE_LABEL,
  MAP_AWAITING_RULE,
  amazonGapBelowMap,
  mapAwaitingCount,
  mapAwaitingSentence,
  mapExposure,
  mapExposureCoverage,
  mapExposureOrder,
  mapExposureSummary,
  mapExposureSummaryTip,
  mapExposureTip,
  mapUnitsLookup,
  NO_SALES_LABEL,
  formatKeepaValue,
  formatMapUnits,
  mapKeepaSummaryTip,
  mapNoSalesCount,
  type MapUnitsRow,
} from "../lib/fender-canvas/map-exposure.ts";
import { KEEPA_DROPS_CURVE } from "../lib/estimates/benchmarks.ts";
import { withoutApprovedExceptions } from "../lib/fender-canvas/map-approved-exceptions.ts";
import { cells } from "./fixtures/retailer-rows.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/* FDD R-09: MAP exposure is violations N of M, price gap, estimated monthly units, and
   discounted retail value (gap times units), labeled analyst estimate and never lost revenue.
   A listing without units is awaiting inputs, never $0. */

function row(asin: string, overrides: Partial<MapSourceRow> = {}): MapSourceRow {
  return {
    asin,
    model_name: `Listing ${asin}`,
    title: null,
    map_price: 100,
    offer_price: 80,
    amz_leakage: -20,
    worst_leakage: -20,
    ...overrides,
  };
}

function units(asin: string, value: number | null, snapshot: string | null = "2026-11-09"): MapUnitsRow {
  return { asin, smartscout_monthly_units: value, smartscout_snapshot_date: snapshot };
}

const ROWS: MapSourceRow[] = [
  row("B000000001"), // $20 x 10 units
  row("B000000002", { offer_price: 95, amz_leakage: -5, worst_leakage: -5 }), // $5 x 4 units
  row("B000000003"), // no SmartScout record
  row("B000000004"), // SmartScout record, no unit estimate
  row("B000000005"), // zero units
  // Below MAP at Walmart only: Amazon sells at MAP.
  row("B000000006", {
    offer_price: 100,
    amz_leakage: 0,
    retailers: cells("B000000006", { walmart: { price: 70 } }, 100),
    worst_leakage: -30,
  }),
];

const LOOKUP = mapUnitsLookup([
  units("B000000001", 10),
  units("B000000002", 4),
  units("B000000004", null),
  units("B000000005", 0),
  units("B000000006", 50),
]);

test("discounted retail value is the Amazon gap times SmartScout monthly units", () => {
  const exposure = mapExposure(ROWS[0], LOOKUP);
  assert.deepEqual(exposure, { status: "estimated", source: "smartscout", gap: 20, units: 10, value: 200, snapshotDate: "2026-11-09" });
  const tip = mapExposureTip(exposure);
  assert.match(tip, /\$20\.00 below MAP on Amazon × 10 estimated monthly units \(SmartScout\) = \$200\.00 a month/);
  assert.match(tip, /Analyst estimate/);
  assert.match(tip, /SmartScout read Nov 9, 2026/);
});

test("the Amazon gap comes from stored leakage, then from MAP minus the Amazon price", () => {
  assert.equal(amazonGapBelowMap(row("A", { amz_leakage: -12.5 })), 12.5);
  assert.equal(amazonGapBelowMap(row("A", { amz_leakage: null, map_price: 100, offer_price: 91 })), 9);
  assert.equal(amazonGapBelowMap(row("A", { amz_leakage: 0 })), null);
  assert.equal(amazonGapBelowMap(row("A", { amz_leakage: 15 })), null);
  assert.equal(amazonGapBelowMap(row("A", { amz_leakage: null, offer_price: null })), null);
});

test("a listing without usable units is awaiting inputs with its reason, never $0", () => {
  const reasons = ROWS.slice(2).map((item) => {
    const exposure = mapExposure(item, LOOKUP);
    assert.equal(exposure.status, "awaiting");
    assert.equal("value" in exposure, false, "an awaiting listing carries no dollar value");
    return exposure.status === "awaiting" ? exposure.reason : null;
  });
  assert.deepEqual(reasons, ["no_units_source", "no_units_estimate", "no_units_sold", "other_retailer_only"]);
  for (const item of ROWS.slice(2)) {
    const tip = mapExposureTip(mapExposure(item, LOOKUP));
    assert.match(tip, new RegExp(`^${AWAITING_INPUTS_LABEL}\\.`));
    assert.doesNotMatch(tip, /\$0\.00/);
  }
});

test("a gap at another retailer is not multiplied by Amazon units", () => {
  const exposure = mapExposure(ROWS[5], LOOKUP);
  assert.equal(exposure.status, "awaiting");
  // The stored SmartScout estimate still shows in the units column.
  assert.equal(exposure.units, 50);
  assert.match(mapExposureTip(exposure), /unit estimate is for Amazon/);
});

test("the summary counts estimated and awaiting listings and totals one source", () => {
  const summary = mapExposureSummary(ROWS, LOOKUP);
  assert.equal(summary.violations, 6);
  assert.equal(summary.estimated, 2);
  assert.equal(summary.keepaEstimated, 0);
  assert.equal(summary.noSales, 0);
  assert.equal(summary.keepaValue, null);
  assert.equal(summary.awaiting, 4);
  assert.equal(summary.totalValue, 220);
  assert.equal(summary.totalUnits, 14);
  assert.equal(summary.source, "SmartScout");
  assert.equal(summary.latestSnapshot, "2026-11-09");
  assert.deepEqual(summary.awaitingByReason, {
    no_units_source: 1,
    no_units_estimate: 1,
    no_units_sold: 1,
    other_retailer_only: 1,
  });
  assert.equal(mapExposureCoverage(summary), "Covers 2 of 6 listings below MAP.");
  assert.equal(mapAwaitingCount(summary), "4 are awaiting inputs.");
  assert.match(mapAwaitingSentence(summary) ?? "", /^4 are awaiting inputs and are not counted as \$0: /);
  const tip = mapExposureSummaryTip(summary, "1 listing set aside as an approved exception is left out of this count.");
  assert.match(tip, /price gap below MAP on Amazon times its SmartScout estimated monthly units/);
  assert.match(tip, /Covers 2 of 6 listings below MAP\./);
  // The tooltip says what is awaited: units exist only for Amazon, and zero units count as awaiting.
  assert.match(tip, /Unit estimates exist only for Amazon/);
  assert.match(tip, /only at another retailer/);
  assert.match(tip, /nor a Keepa read, is awaiting inputs/);
  assert.equal(tip.includes(MAP_AWAITING_RULE), true);
  assert.match(tip, /analyst estimate/);
  assert.match(tip, /approved exception is left out/);
});

test("no estimated listing leaves the total empty, never $0", () => {
  const summary = mapExposureSummary(ROWS.slice(2), LOOKUP);
  assert.equal(summary.estimated, 0);
  assert.equal(summary.totalValue, null);
  assert.equal(summary.totalUnits, null);
  const none = mapExposureSummary([], LOOKUP);
  assert.equal(none.totalValue, null);
  assert.equal(mapAwaitingSentence(none), null);
  assert.equal(mapAwaitingCount(none), null);
});

test("an approved exception leaves the exposure total (R-12)", () => {
  const counted = withoutApprovedExceptions(ROWS, new Set(["B000000001"]));
  const summary = mapExposureSummary(counted, LOOKUP);
  assert.equal(summary.violations, 5);
  assert.equal(summary.estimated, 1);
  assert.equal(summary.totalValue, 20);
});

test("the table leads with the largest estimate, then awaiting listings in the read order", () => {
  const order = mapExposureOrder([ROWS[2], ROWS[1], ROWS[5], ROWS[0]], LOOKUP).map((item) => item.asin);
  assert.deepEqual(order, ["B000000001", "B000000002", "B000000003", "B000000006"]);
});

test("the exposure is labeled analyst estimate and never lost revenue", () => {
  assert.equal(ANALYST_ESTIMATE_LABEL, "analyst estimate");
  assert.equal(MAP_EXPOSURE_LABEL, "Discounted retail value");
  const sources = [
    "components/v3/live/MapExposureCard.tsx",
    "components/v3/live/MapListingsTable.tsx",
    "components/v3/live/MapChannelPanel.tsx",
    "lib/export/map-export.ts",
  ].map(read);
  for (const source of sources) {
    assert.doesNotMatch(source, /lost revenue|lost sales/i);
    assert.doesNotMatch(source, /duration/i, "no duration column until MAP history is stored");
  }
  const lib = read("lib/fender-canvas/map-exposure.ts");
  // The one mention is the comment that rules the label out.
  assert.equal((lib.match(/lost revenue/gi) ?? []).length, 1);
  const card = read("components/v3/live/MapExposureCard.tsx");
  assert.match(card, /ANALYST_ESTIMATE_LABEL/);
  assert.match(card, /PartialFigureMark/);
  assert.match(card, /AWAITING_INPUTS_LABEL/);
  const table = read("components/v3/live/MapListingsTable.tsx");
  assert.match(table, /MAP_UNITS_COLUMN_ID/);
  assert.match(table, /MAP_EXPOSURE_COLUMN_ID/);
  assert.match(table, /SET_ASIDE_SORT_COLUMN/);
});

test("the CSV carries the same exposure columns and population sentence", () => {
  const source = read("lib/export/map-export.ts");
  assert.match(source, /loadMapUnits/);
  assert.match(source, /mapExposureOrder/);
  assert.match(source, /MAP_EXPOSURE_ORDER/);
  assert.match(source, /withoutApprovedExceptions/);
  assert.match(source, /mapAwaitingSentence/);
});

/* Keepa estimate (R-09 with Keepa as a sales source, Brian Magazu 8 Dec 2026; formula awaiting his
   approval): only where SmartScout has no units; its own total, never added to SmartScout's. */

function keepaUnits(asin: string, drops: number | null, ss: number | null = null, snapshot: string | null = null): MapUnitsRow {
  return { asin, smartscout_monthly_units: ss, smartscout_snapshot_date: snapshot, sales_rank_drops_30: drops, keepa_checked_at: "2026-12-08T01:00:00Z" };
}

const KEEPA_ROWS: MapSourceRow[] = [
  row("B00000000A"), // SmartScout 10 units, 15 drops: SmartScout wins
  row("B00000000B"), // no SmartScout record, 1 drop
  row("B00000000C", { amz_leakage: -65, offer_price: 35, worst_leakage: -65 }), // archived, 5 drops
  row("B00000000D"), // SmartScout says 0, 13 drops
  row("B00000000E"), // no SmartScout record, 0 drops
  row("B00000000F"), // no Keepa read either
];

const KEEPA_LOOKUP = mapUnitsLookup([
  keepaUnits("B00000000A", 15, 10, "2026-12-07"),
  keepaUnits("B00000000B", 1),
  keepaUnits("B00000000C", 5, null, "2026-12-07"),
  keepaUnits("B00000000D", 13, 0, "2026-12-07"),
  keepaUnits("B00000000E", 0),
]);

test("SmartScout units win over a Keepa drop count", () => {
  const exposure = mapExposure(KEEPA_ROWS[0], KEEPA_LOOKUP);
  assert.equal(exposure.status, "estimated");
  assert.equal(exposure.status === "estimated" && exposure.source, "smartscout");
  assert.equal(exposure.status === "estimated" && exposure.value, 200);
});

test("without SmartScout units, Keepa drops become units through the calibrated band", () => {
  const one = mapExposure(KEEPA_ROWS[1], KEEPA_LOOKUP);
  assert.ok(one.status === "estimated" && one.source === "keepa");
  assert.equal(one.drops, 1);
  assert.equal(one.units, KEEPA_DROPS_CURVE.bands[0].mid);
  assert.equal(one.value, Math.round(20 * KEEPA_DROPS_CURVE.bands[0].mid * 100) / 100);
  assert.ok(one.valueLow <= one.value && one.value <= one.valueHigh);
  assert.equal(one.smartscout, "no_units_source");
  const tip = mapExposureTip(one);
  assert.match(tip, /\$20\.00 below MAP on Amazon × 0\.2 estimated monthly units \(Keepa\) = \$4\.27 a month, range \$2\.36 to \$6\.17/);
  assert.match(tip, /SmartScout has no record of this listing/);
  assert.match(tip, /Keepa saw 1 Amazon sales-rank drop in the last 30 days/);
  assert.match(tip, /Listings SmartScout tracks with 1 sales-rank drop in 30 days sell 0\.2 units a month on average \(range 0\.1 to 0\.3, 75 listings, read Dec 8, 2026\)/);
  assert.match(tip, /Analyst estimate/);
  assert.match(tip, /Keepa read Dec 8, 2026/);

  // Worked example: an archived listing $65 below MAP with 5 drops is 1.6907 units, $109.90 a month.
  const five = mapExposure(KEEPA_ROWS[2], KEEPA_LOOKUP);
  assert.ok(five.status === "estimated" && five.source === "keepa");
  assert.equal(five.value, 109.9);
  assert.equal(five.valueLow, 81.94);
  assert.equal(five.valueHigh, 137.86);
  assert.equal(five.smartscout, "no_units_estimate");

  // SmartScout's zero is not a unit estimate to multiply: Keepa's drops apply.
  const zero = mapExposure(KEEPA_ROWS[3], KEEPA_LOOKUP);
  assert.ok(zero.status === "estimated" && zero.source === "keepa");
  assert.equal(zero.smartscout, "no_units_sold");
  assert.match(mapExposureTip(zero), /SmartScout estimates 0 units for this listing/);
});

test("no SmartScout units and no drops reads No sales seen in 30 days, never $0", () => {
  const exposure = mapExposure(KEEPA_ROWS[4], KEEPA_LOOKUP);
  assert.equal(exposure.status, "no_sales");
  assert.equal("value" in exposure, false);
  const tip = mapExposureTip(exposure);
  assert.match(tip, new RegExp(`^${NO_SALES_LABEL}\\.`));
  assert.doesNotMatch(tip, /\$0\.00/);
  assert.equal(NO_SALES_LABEL, "No sales seen in 30 days");
  // No Keepa read at all stays awaiting inputs.
  const none = mapExposure(KEEPA_ROWS[5], KEEPA_LOOKUP);
  assert.equal(none.status, "awaiting");
});

test("the Keepa total is its own range, beside the SmartScout total and never added to it", () => {
  const summary = mapExposureSummary(KEEPA_ROWS, KEEPA_LOOKUP, Date.parse("2026-12-08T12:00:00Z"));
  assert.equal(summary.violations, 6);
  assert.equal(summary.estimated, 1);
  assert.equal(summary.totalValue, 200);
  assert.equal(summary.keepaEstimated, 3);
  assert.equal(summary.noSales, 1);
  assert.equal(summary.awaiting, 1);
  assert.ok(summary.keepaValue);
  const band = (drops: number) => KEEPA_DROPS_CURVE.bands.find((b) => drops >= b.minDrops && drops <= b.maxDrops)!;
  const mid = Math.round((20 * band(1).mid + 65 * band(5).mid + 20 * band(13).mid) * 100) / 100;
  assert.ok(Math.abs(summary.keepaValue.mid - mid) < 0.02);
  assert.ok(summary.keepaValue.low < summary.keepaValue.mid && summary.keepaValue.mid < summary.keepaValue.high);
  assert.equal(summary.keepaStale, null);
  assert.equal(
    mapExposureCoverage(summary),
    "Covers 4 of 6 listings below MAP: 1 on SmartScout units, 3 on a Keepa estimate.",
  );
  assert.equal(mapNoSalesCount(summary), "1 shows no sales in 30 days.");
  assert.equal(mapAwaitingCount(summary), "1 is awaiting inputs.");
  const tip = mapExposureSummaryTip(summary);
  assert.match(tip, /never added/);
  assert.match(tip, /463 Fender listings read Dec 8, 2026/);
  const keepaTip = mapKeepaSummaryTip(summary);
  assert.match(keepaTip, /added across the 3 listings that have no SmartScout units/);
  assert.match(keepaTip, /two standard errors/);
  assert.match(formatKeepaValue(summary.keepaValue), /^\$\d.* a month, range \$.* to \$/);
});

test("the table orders SmartScout and Keepa rows together by value, then rows without a figure", () => {
  const order = mapExposureOrder([KEEPA_ROWS[4], KEEPA_ROWS[1], KEEPA_ROWS[2], KEEPA_ROWS[0]], KEEPA_LOOKUP).map((item) => item.asin);
  assert.deepEqual(order, ["B00000000A", "B00000000C", "B00000000B", "B00000000E"]);
});

test("Keepa units read with one decimal, SmartScout units as whole numbers", () => {
  assert.equal(formatMapUnits(0.2133), "0.2");
  assert.equal(formatMapUnits(32.5658), "33");
  assert.equal(formatMapUnits(7), "7");
});

test("the unit read asks for the Keepa drop count and read time", () => {
  const lib = read("lib/fender-canvas/map-exposure.ts");
  assert.match(lib, /sales_rank_drops_30,keepa_checked_at/);
  const card = read("components/v3/live/MapExposureCard.tsx");
  assert.match(card, /KeepaTotal/);
  assert.match(card, /mapKeepaSummaryTip/);
  const table = read("components/v3/live/MapListingsTable.tsx");
  assert.match(table, /NO_SALES_LABEL/);
});
