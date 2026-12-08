// Keepa drops-to-units curve (MAP Leakage, R-09): the stored curve in benchmarks.ts is what
// calibrateDropsCurve gives on the 8 Dec 2026 read, so the register, the code and the data agree.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { KEEPA_DROPS_CURVE } from "../lib/estimates/benchmarks.ts";
import { calibrateDropsCurve, dropsBandLabel, dropsCurveBand, spearman, type DropsCurvePoint } from "../lib/estimates/drops-curve.ts";

type Fixture = { readOn: string; fender: number[][]; ledlenser: number[][] };
const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/keepa-drops-calibration-2026-12-08.json", import.meta.url), "utf8"),
) as Fixture;

function points(entries: number[][]): DropsCurvePoint[] {
  return entries.flatMap(([drops, units, n]) => Array.from({ length: n }, () => ({ drops, units })));
}

test("the stored curve is the calibration of the 8 Dec 2026 Fender read", () => {
  const curve = calibrateDropsCurve(points(fixture.fender), {
    calibratedClient: KEEPA_DROPS_CURVE.calibratedClient,
    calibratedOn: fixture.readOn,
    basis: KEEPA_DROPS_CURVE.basis,
  });
  assert.ok(curve);
  assert.deepEqual(curve, KEEPA_DROPS_CURVE);
  assert.equal(curve.listings, 463);
});

test("bands rise with drops, hold at least ten listings, and keep low <= mid <= high", () => {
  let previous = -1;
  for (const band of KEEPA_DROPS_CURVE.bands) {
    assert.ok(band.listings >= 10, dropsBandLabel(band));
    assert.ok(band.low <= band.mid && band.mid <= band.high, dropsBandLabel(band));
    assert.ok(band.mid >= previous, `${dropsBandLabel(band)} does not fall below the band before it`);
    previous = band.mid;
  }
  assert.equal(KEEPA_DROPS_CURVE.bands[0].minDrops, 1);
  assert.equal(KEEPA_DROPS_CURVE.bands.at(-1)!.maxDrops, Number.POSITIVE_INFINITY);
});

test("zero or missing drops have no band; every positive count has one", () => {
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, 0), null);
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, null), null);
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, 1)?.minDrops, 1);
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, 5)?.minDrops, 2);
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, 13)?.minDrops, 11);
  assert.equal(dropsCurveBand(KEEPA_DROPS_CURVE, 99)?.minDrops, 31);
  assert.equal(dropsBandLabel({ minDrops: 2, maxDrops: 10 }), "2 to 10");
  assert.equal(dropsBandLabel({ minDrops: 31, maxDrops: Number.POSITIVE_INFINITY }), "31 or more");
});

test("Ledlenser's own listings are too few and too weakly related to set bands of their own", () => {
  const ledlenser = calibrateDropsCurve(points(fixture.ledlenser), { calibratedClient: "ledlenser", calibratedOn: fixture.readOn, basis: "" });
  assert.ok(ledlenser);
  assert.equal(ledlenser.listings, 30);
  assert.equal(ledlenser.bands.length, 1, "thin bands merge into one");
  assert.ok(ledlenser.spearman < 0.2);
  assert.ok(KEEPA_DROPS_CURVE.spearman > 0.55);
});

test("spearman handles ties and perfect order", () => {
  assert.equal(spearman([1, 2, 3], [10, 20, 30]), 1);
  assert.equal(spearman([1, 2, 3], [30, 20, 10]), -1);
  assert.ok(Math.abs(spearman([1, 1, 2, 2], [1, 2, 3, 4]) - 0.8944) < 1e-3);
});
