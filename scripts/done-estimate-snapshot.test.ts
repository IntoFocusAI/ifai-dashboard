// Worker 35.3: the estimate a to-do carried when it was marked Done (lib/set-aside/done-estimate.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EstimateResult } from "../lib/estimates/types.ts";
import {
  BENCHMARK_REGISTER_VERSION,
  buildDoneEstimateSnapshot,
  currentSnapshot,
  listingRowEstimate,
  markDoneThenSnapshot,
  saveDoneEstimateSnapshot,
  snapshotRpcArgs,
  type DoneEstimateSnapshotRow,
} from "../lib/set-aside/done-estimate.ts";

function estimate(patch: Partial<EstimateResult> = {}): EstimateResult {
  return {
    lineId: "buy_box",
    status: "estimated",
    range: { low: 1200, mid: 2500, high: 4100 },
    label: "analyst estimate",
    asterisk: true,
    countsInTotal: true,
    trail: {
      lineId: "buy_box",
      title: "Buy Box, a month",
      means: "Sales lost in a month while the Buy Box is withheld.",
      formula: "The yearly figure divided by 12. Sales per day x days without the Buy Box x lost share.",
      inputs: [{ key: "days", label: "Days without the Buy Box", value: 12, unit: "days", kind: "collected", source: "canvas_listing_sales_loss_v2.no_buy_box_days_30", asOf: "2026-12-02" }],
      coverage: { total: 10, measured: 6, estimated: 2, notAvailable: 2, partial: true, tooltip: "Based on 8 of 10 listings", sentence: "6 of 10 listings measured, 2 estimated, 2 Not available*" },
      salesSources: {} as EstimateResult["trail"]["salesSources"],
      benchmarks: [{ id: "buy_box_lost_share", label: "Lost share", unit: "share", low: 0.7, mid: 0.8, high: 0.9, basis: "approved_assumption", credibility: "", sources: [] }],
      sources: [],
      confidence: "medium",
      confidenceReason: "Most listings measured.",
      notes: ["A note."],
      listings: [
        { asin: "B000000001", title: null, salesSource: "smartscout", salesBasis: "measured", annualSales: 1, touchedSales: 1, range: { low: 1, mid: 1, high: 1 }, detail: {} },
      ],
    },
    ...patch,
  };
}

test("an item with an estimate stores its monthly low, mid and high, its line and its trail", () => {
  const snap = buildDoneEstimateSnapshot(estimate());
  assert.deepEqual([snap.monthlyLow, snap.monthlyMid, snap.monthlyHigh], [1200, 2500, 4100]);
  assert.equal(snap.estimateLine, "buy_box");
  assert.equal(snap.reasonCode, null);
  assert.equal(snap.rangeOnly, false);
  assert.equal(snap.benchmarkVersion, BENCHMARK_REGISTER_VERSION);
  assert.ok("formula" in snap.trail);
  if (!("formula" in snap.trail)) return;
  assert.match(snap.trail.formula, /divided by 12/);
  assert.equal(snap.trail.label, "analyst estimate");
  assert.equal(snap.trail.asterisk, true);
  assert.equal(snap.trail.inputs[0].source, "canvas_listing_sales_loss_v2.no_buy_box_days_30");
  assert.deepEqual(snap.trail.benchmarks, [{ id: "buy_box_lost_share", low: 0.7, mid: 0.8, high: 0.9, basis: "approved_assumption" }]);
  assert.equal(snap.trail.coverage.notAvailable, 2);
  // Listings are counted, not copied, so the row stays small.
  assert.equal(snap.trail.listingCount, 1);
  assert.equal("listings" in snap.trail, false);
});

test("an item with no approved estimate stores null amounts and reason no_estimate", () => {
  for (const shown of [null, undefined]) {
    const snap = buildDoneEstimateSnapshot(shown);
    assert.deepEqual([snap.monthlyLow, snap.monthlyMid, snap.monthlyHigh], [null, null, null]);
    assert.equal(snap.reasonCode, "no_estimate");
    assert.equal(snap.estimateLine, null);
    assert.deepEqual(snap.trail, {});
    assert.equal(snap.benchmarkVersion, BENCHMARK_REGISTER_VERSION);
  }
});

test("a figure that read Not available* stores reason not_available with its line and trail", () => {
  const snap = buildDoneEstimateSnapshot(estimate({ status: "not_available", range: null }));
  assert.equal(snap.reasonCode, "not_available");
  assert.equal(snap.monthlyMid, null);
  assert.equal(snap.estimateLine, "buy_box");
  assert.ok("formula" in snap.trail);
});

test("a range-only figure keeps its range and says so", () => {
  const snap = buildDoneEstimateSnapshot(
    estimate({ lineId: "ai_unbranded", rangeOnly: true, asterisk: false, range: { low: 300.5, mid: 900.25, high: 2400.75 } }),
  );
  assert.equal(snap.rangeOnly, true);
  assert.equal(snap.estimateLine, "ai_unbranded");
  assert.deepEqual([snap.monthlyLow, snap.monthlyMid, snap.monthlyHigh], [300.5, 900.25, 2400.75]);
});

test("a range out of order or not finite is never stored as amounts", () => {
  for (const range of [{ low: 5, mid: 2, high: 3 }, { low: -1, mid: 2, high: 3 }, { low: 1, mid: Number.NaN, high: 3 }]) {
    const snap = buildDoneEstimateSnapshot(estimate({ range }));
    assert.equal(snap.reasonCode, "not_available");
    assert.equal(snap.monthlyMid, null);
    assert.ok("invalidRange" in snap.trail);
  }
});

test("the rpc arguments match the database function and the version fits its check", () => {
  const args = snapshotRpcArgs("client-a", "command_center_queue", "buybox-suppression", buildDoneEstimateSnapshot(estimate()));
  assert.deepEqual(Object.keys(args).sort(), [
    "p_benchmark_version", "p_check_key", "p_client_key", "p_entity_key", "p_estimate_line",
    "p_monthly_high", "p_monthly_low", "p_monthly_mid", "p_range_only", "p_reason_code", "p_trail",
  ]);
  assert.match(BENCHMARK_REGISTER_VERSION, /^[a-z0-9_.:-]{1,60}$/);
  assert.ok(JSON.stringify(args.p_trail).length < 65536);
});

function row(patch: Partial<DoneEstimateSnapshotRow>): DoneEstimateSnapshotRow {
  return {
    id: "s1", set_aside_id: "r1", client_key: "client-a", check_key: "command_center_queue", entity_key: "item",
    done_at: "2026-12-01T10:00:00.123456+00:00", monthly_low: 1, monthly_mid: 2, monthly_high: 3, range_only: false,
    estimate_line: "buy_box", reason_code: null, trail: {}, benchmark_version: BENCHMARK_REGISTER_VERSION,
    captured_by_user_id: null, captured_at: "2026-12-01T10:00:01+00:00",
    ...patch,
  };
}

test("reopen then Done again appends: the newest snapshot for the open Done is current, earlier ones stay", () => {
  const first = row({ id: "first", monthly_mid: 2 });
  const second = row({ id: "second", done_at: "2026-12-03T09:00:00.5+00:00", captured_at: "2026-12-03T09:00:01+00:00", monthly_mid: 9 });
  const other = row({ id: "other", set_aside_id: "r2", done_at: "2026-12-03T09:00:00.5+00:00" });
  const rows = [first, second, other];
  const done = { id: "r1", status: "active", outcome: "done", set_at: "2026-12-03T09:00:00.5+00:00" };
  assert.equal(currentSnapshot(rows, done)?.id, "second");
  // Before the reopen, the first Done's snapshot was current.
  assert.equal(currentSnapshot([first], { ...done, set_at: first.done_at })?.id, "first");
  // Reopened, or set aside: no current snapshot.
  assert.equal(currentSnapshot(rows, { ...done, status: "reopened" }), null);
  assert.equal(currentSnapshot(rows, { ...done, outcome: "set_aside" }), null);
  // Done again with no snapshot yet: none, never the earlier Done's figure.
  assert.equal(currentSnapshot([first], done), null);
  // Two rows for the same Done: the newest capture wins.
  const later = row({ ...second, id: "later", captured_at: "2026-12-03T09:00:05+00:00" });
  assert.equal(currentSnapshot([second, later], done)?.id, "later");
});

test("a snapshot failure never fails the Done", async () => {
  const warn = console.warn;
  const warnings: string[] = [];
  console.warn = (message: string) => void warnings.push(String(message));
  try {
    const ok = { ok: true as const };
    // The snapshot rejects, throws, or the rpc answers with an error: the Done still succeeds.
    assert.deepEqual(await markDoneThenSnapshot(async () => ok, () => Promise.reject(new Error("network"))), ok);
    assert.deepEqual(await markDoneThenSnapshot(async () => ok, () => { throw new Error("thrown"); }), ok);
    const args = snapshotRpcArgs("client-a", "command_center_queue", "item", buildDoneEstimateSnapshot(null));
    const saved = await saveDoneEstimateSnapshot(async () => ({ error: { message: "That item is not marked Done." } }), args);
    assert.deepEqual(saved, { ok: false, error: "That item is not marked Done." });
    const thrown = await saveDoneEstimateSnapshot(() => { throw new Error("offline"); }, args);
    assert.deepEqual(thrown, { ok: false, error: "offline" });
    assert.deepEqual(await saveDoneEstimateSnapshot(async () => ({ error: null }), args), { ok: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(warnings.some((w) => w.includes("network")));
    assert.ok(warnings.some((w) => w.includes("thrown")));
    assert.ok(warnings.some((w) => w.includes("not marked Done")));
  } finally {
    console.warn = warn;
  }
});

test("the Done does not wait for the snapshot, and a failed Done saves no snapshot", async () => {
  let release: () => void = () => {};
  let started = 0;
  const pending = () => {
    started += 1;
    return new Promise<void>((resolve) => (release = resolve));
  };
  const result = await markDoneThenSnapshot(async () => ({ ok: true }), pending);
  assert.equal(result.ok, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(started, 1);
  release();

  let called = false;
  const failed = await markDoneThenSnapshot(async () => ({ ok: false, error: "Enter your name." }), async () => void (called = true));
  assert.deepEqual(failed, { ok: false, error: "Enter your name." });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(called, false);
});

// Worker 37.8: a Done on a table row saves the figure the row showed, the same way Priorities does.
const ROW = { asin: "B000000009", title: null, salesSource: "smartscout" as const, salesBasis: "measured" as const, annualSales: 9, touchedSales: 9, range: { low: 300, mid: 700, high: 900 }, detail: {} };

test("a table row's Done saves the row's own range, line and trail, like a Priorities Done", () => {
  const snap = buildDoneEstimateSnapshot(listingRowEstimate(estimate(), ROW));
  assert.deepEqual([snap.monthlyLow, snap.monthlyMid, snap.monthlyHigh], [300, 700, 900]);
  assert.equal(snap.estimateLine, "buy_box");
  assert.equal(snap.reasonCode, null);
  assert.ok("formula" in snap.trail);
  if ("formula" in snap.trail) assert.equal(snap.trail.listingCount, 1);
  const args = snapshotRpcArgs("client-a", "buybox_suppression", ROW.asin, snap);
  assert.equal(args.p_monthly_mid, 700);
  assert.equal(args.p_reason_code, null);
});

test("a table row with no figure saves not_available; no line yet saves no_estimate", () => {
  const na = buildDoneEstimateSnapshot(listingRowEstimate(estimate(), { ...ROW, range: null }));
  assert.equal(na.reasonCode, "not_available");
  assert.equal(na.monthlyMid, null);
  assert.equal(buildDoneEstimateSnapshot(listingRowEstimate(estimate(), undefined)).reasonCode, "not_available");
  for (const line of [null, undefined]) {
    assert.equal(buildDoneEstimateSnapshot(listingRowEstimate(line, ROW)).reasonCode, "no_estimate");
  }
});
