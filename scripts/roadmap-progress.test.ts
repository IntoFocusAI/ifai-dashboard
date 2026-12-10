// Worker 37.7: Roadmap · Progress (S-03). Won back, still open, windows, test-record exclusion, the series.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { DoneEstimateSnapshotRow } from "../lib/set-aside/done-estimate.ts";
import {
  PROGRESS_TRACKING_START,
  WON_BACK_LINES,
  byWindow,
  closedLines,
  countsForProgress,
  cumulativeSeries,
  isTestDoneRecord,
  progressEntries,
  snapshotEstimate,
  stillOpen,
  wonBack,
  type ProgressDoneRecord,
} from "../lib/roadmap/progress.ts";
import * as copy from "../components/v3/live/progress/progress-copy.ts";
import { rollupMeasuredTotal, rollupPhase1 } from "../lib/estimates/rollup.ts";
import { catalogSalesCoverage, emptySalesSplit } from "../lib/estimates/sales-coverage.ts";

function record(patch: Partial<ProgressDoneRecord> = {}): ProgressDoneRecord {
  return {
    id: "r1",
    client_key: "fmic",
    check_key: "command_center_queue",
    entity_key: "buy-box",
    entity_label: "Win back the Buy Box",
    status: "active",
    outcome: "done",
    note: "Fixed with the seller",
    set_at: "2026-12-05T15:00:00Z",
    ...patch,
  };
}

function snap(patch: Partial<DoneEstimateSnapshotRow> = {}): DoneEstimateSnapshotRow {
  return {
    id: "s1",
    set_aside_id: "r1",
    client_key: "fmic",
    check_key: "command_center_queue",
    entity_key: "buy-box",
    done_at: "2026-12-05T15:00:00Z",
    monthly_low: 1000,
    monthly_mid: 2000,
    monthly_high: 3500,
    range_only: false,
    estimate_line: "buy_box",
    reason_code: null,
    trail: {
      title: "Buy Box, a month",
      means: "Sales lost in a month while the Buy Box is withheld.",
      formula: "The yearly figure divided by 12.",
      label: "analyst estimate",
      asterisk: false,
      status: "estimated",
      inputs: [],
      benchmarks: [{ id: "buy_box_lost_share", low: 0.1, mid: 0.2, high: 0.3, basis: "published" }],
      coverage: { total: 4, measured: 4, estimated: 0, notAvailable: 0, sentence: "4 of 4 listings measured" },
      confidence: "medium",
      confidenceReason: "Measured listings.",
      listingCount: 4,
      notes: [],
    },
    benchmark_version: "bm-1",
    captured_by_user_id: null,
    captured_at: "2026-12-05T15:00:02Z",
    ...patch,
  };
}

const PHASES: Record<string, "days_1_30" | "days_31_60" | "days_61_90"> = { "buy-box": "days_1_30", specs: "days_31_60", outreach: "days_61_90" };
const windowOf = (r: ProgressDoneRecord) => (r.check_key === "command_center_queue" ? (PHASES[r.entity_key] ?? null) : null);

test("test records are told apart by a note of 'test' (alone or first word, any case)", () => {
  assert.equal(isTestDoneRecord({ note: "test" }), true);
  assert.equal(isTestDoneRecord({ note: "  Test run on staging" }), true);
  assert.equal(isTestDoneRecord({ note: "TEST" }), true);
  assert.equal(isTestDoneRecord({ note: "tested the fix with the seller" }), false);
  assert.equal(isTestDoneRecord({ note: "Fixed, see test plan" }), false);
  assert.equal(isTestDoneRecord({ note: null }), false);
});

test("only open Dones since tracking began, and no test records, count", () => {
  assert.equal(countsForProgress(record()), true);
  assert.equal(countsForProgress(record({ status: "reopened" })), false);
  assert.equal(countsForProgress(record({ outcome: "set_aside" })), false);
  assert.equal(countsForProgress(record({ set_at: "2026-12-02T23:59:59Z" })), false);
  assert.equal(countsForProgress(record({ set_at: `${PROGRESS_TRACKING_START}T00:00:00Z` })), true);
  assert.equal(countsForProgress(record({ note: "test" })), false);
  // The only Done record on production on 8 Dec 2026, as the review account reads it: excluded.
  const production = record({ id: "55d3", entity_key: "own-pages", status: "reopened", note: "test", set_at: "2026-11-30T19:09:45.368996+00:00" });
  assert.equal(countsForProgress(production), false);
});

test("won back adds the monthly estimates the Done listing fixes carried; N of M counts items with none", () => {
  const records = [
    record(),
    record({ id: "r2", entity_key: "specs", entity_label: "Add specs", set_at: "2026-12-06T10:00:00Z" }),
    record({ id: "r3", entity_key: "B0TEST", check_key: "buy_box_asin", entity_label: null, set_at: "2026-12-06T12:00:00Z" }),
    record({ id: "r4", note: "test", set_at: "2026-12-07T12:00:00Z" }),
  ];
  const snapshots = [
    snap(),
    snap({ id: "s2", set_aside_id: "r2", entity_key: "specs", estimate_line: "missing_specs", done_at: "2026-12-06T10:00:00Z", monthly_low: 500, monthly_mid: 800, monthly_high: 1200 }),
    snap({ id: "s3", set_aside_id: "r3", entity_key: "B0TEST", done_at: "2026-12-06T12:00:00Z", monthly_low: null, monthly_mid: null, monthly_high: null, reason_code: "no_estimate", estimate_line: null, trail: {} }),
    snap({ id: "s4", set_aside_id: "r4", done_at: "2026-12-07T12:00:00Z", monthly_mid: 99999, monthly_high: 99999 }),
  ];
  const entries = progressEntries(records, snapshots, windowOf);
  assert.deepEqual(entries.map((e) => e.record.id), ["r3", "r2", "r1"]);
  assert.equal(entries[0].label, "B0TEST");
  const { added, ...sum } = wonBack(entries);
  assert.deepEqual(sum, { low: 1500, mid: 2800, high: 4700, priced: 2, total: 3 });
  assert.deepEqual([...added].sort(), ["r1", "r2"]);
  const empty = wonBack([]);
  assert.deepEqual([empty.low, empty.mid, empty.high, empty.priced, empty.total], [0, 0, 0, 0, 0]);
});

test("won back follows the overlap rules: MAP and AI shares listed, not added; each line once", () => {
  assert.deepEqual([...WON_BACK_LINES].sort(), ["amazon_bullets", "aplus", "buy_box", "miscategorized", "missing_specs", "out_of_stock", "splintered"]);
  const records = [
    record({ id: "bb-new", set_at: "2026-12-07T10:00:00Z" }),
    record({ id: "bb-old", entity_key: "B0X", check_key: "buy_box_asin", set_at: "2026-12-04T10:00:00Z" }),
    record({ id: "map", entity_key: "map-leakage", set_at: "2026-12-05T10:00:00Z" }),
    record({ id: "slice", entity_key: "unbranded", set_at: "2026-12-05T11:00:00Z" }),
    record({ id: "pages", entity_key: "own-pages", set_at: "2026-12-05T12:00:00Z" }),
  ];
  const at = (r: ProgressDoneRecord, line: string, mid: number) =>
    snap({ id: `s-${r.id}`, set_aside_id: r.id, entity_key: r.entity_key, done_at: r.set_at, estimate_line: line, monthly_low: mid, monthly_mid: mid, monthly_high: mid });
  const snapshots = [at(records[0], "buy_box", 2000), at(records[1], "buy_box", 700), at(records[2], "map_leakage", 5000), at(records[3], "ai_unbranded", 9000), at(records[4], "brand_site_pages", 3000)];
  const entries = progressEntries(records, snapshots, windowOf);
  const won = wonBack(entries);
  assert.equal(won.mid, 2000);
  assert.deepEqual([...won.added], ["bb-new"]);
  assert.equal(won.priced, 1);
  assert.equal(won.total, 5);
  // The chart ends at the won-back figure.
  const series = cumulativeSeries(entries, new Date("2026-12-08T12:00:00Z"), undefined, won.added);
  assert.equal(series[series.length - 1].mid, 2000);
  assert.equal(series.reduce((n, p) => n + p.added, 0), 5);
});

test("a snapshot from an earlier Done (before a reopen) is not counted for the current Done", () => {
  const entries = progressEntries([record({ set_at: "2026-12-07T09:00:00Z" })], [snap()], windowOf);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].snapshot, null);
  assert.equal(entries[0].monthly, null);
  assert.equal(wonBack(entries).mid, 0);
});

test("Done items group by their 30-60-90 window in the Roadmap's order; others last", () => {
  const records = [
    record({ id: "a", entity_key: "outreach" }),
    record({ id: "b", entity_key: "B0X", check_key: "buy_box_asin" }),
    record({ id: "c", entity_key: "buy-box" }),
    record({ id: "d", entity_key: "gone-from-plan" }),
  ];
  const groups = byWindow(progressEntries(records, [], windowOf));
  assert.deepEqual(groups.map((g) => g.window), ["days_1_30", "days_61_90", "other"]);
  assert.deepEqual(groups[2].entries.map((e) => e.record.id).sort(), ["b", "d"]);
  assert.deepEqual(byWindow([]), []);
});

test("still open is the measured total divided by 12, less won back to date (ST-01, decision 228)", () => {
  const line = (lineId: string, low: number, mid: number, high: number) => ({ ...base(lineId), range: { low, mid, high } });
  const base = (lineId: string) => ({
    lineId, status: "estimated", label: "analyst estimate", asterisk: false, countsInTotal: true,
    trail: { lineId, title: lineId, means: "Added sales in a year.", formula: "f", inputs: [], coverage: { total: 1, measured: 1, estimated: 0, notAvailable: 0, partial: false, tooltip: null, sentence: "" }, salesSources: emptySalesSplit(), benchmarks: [], sources: [], confidence: "medium", confidenceReason: "", notes: [], listings: [] },
  });
  const catalog = catalogSalesCoverage([], {});
  const lines = [line("out_of_stock", 1200, 2400, 3600), line("buy_box", 12000, 24000, 36000), line("aplus", 120, 240, 360)] as never[];
  const phase1 = rollupPhase1(lines, catalog);
  // Lines 8 and 9: $12,000 / $24,000 / $36,000 together, less a 25% retailer share = $9,000 / $18,000 / $27,000.
  const ai = { phase: "ready", unbranded: line("ai_unbranded", 6000, 12000, 18000), branded: line("ai_branded", 6000, 12000, 18000), retailerShare: 0.25, rates: { unbranded: null, branded: null } };
  const est = { phase1, catalog, dataAsOf: "2026-12-10", ai } as never;
  const measured = rollupMeasuredTotal(phase1, { unbranded: ai.unbranded.range, branded: ai.branded.range, retailerShare: 0.25 }, catalog);
  const none = stillOpen(est);
  assert.ok(none && none !== "loading");
  assert.equal(none.sum.mid, measured.range!.mid / 12);
  assert.equal(Math.round(none.sum.mid), Math.round((26640 + 18000) / 12));
  assert.deepEqual([none.sum.priced, none.sum.total], [5, 5]);
  assert.equal(none.result.label, "analyst estimate");
  assert.match(none.result.trail.formula, /^The measured total divided by 12, less won back to date\. /);
  // Won back comes off each of low, mid and high, never below $0.
  const some = stillOpen(est, { low: 100, mid: 200, high: 300 });
  assert.ok(some && some !== "loading");
  assert.deepEqual([some.sum.low, some.sum.mid, some.sum.high], [none.sum.low - 100, none.sum.mid - 200, none.sum.high - 300]);
  const all = stillOpen(est, { low: 1e9, mid: 1e9, high: 1e9 });
  assert.ok(all && all !== "loading");
  assert.deepEqual([all.sum.low, all.sum.mid, all.sum.high], [0, 0, 0]);
  // Won back unread: nothing taken off, and the figure carries the asterisk.
  const unread = stillOpen(est, null);
  assert.ok(unread && unread !== "loading");
  assert.equal(unread.sum.mid, none.sum.mid);
  assert.equal(unread.result.asterisk, true);
  // The AI read loading: still open waits. The AI read failed: Phase 1 alone, with the asterisk.
  assert.equal(stillOpen({ phase1, catalog, dataAsOf: null, ai: { phase: "loading" } } as never), "loading");
  const noAi = stillOpen({ phase1, catalog, dataAsOf: null, ai: { phase: "error", message: "x" } } as never);
  assert.ok(noAi && noAi !== "loading");
  assert.equal(noAi.sum.mid, phase1.range!.mid / 12);
  assert.equal(noAi.result.asterisk, true);
  assert.deepEqual([noAi.sum.priced, noAi.sum.total], [3, 5]);
  assert.ok(noAi.result.trail.notes.some((n) => /Not available\* and left out: AI Search/.test(n)));
  assert.equal(stillOpen({ phase1: { ...phase1, parts: [], range: null, status: "not_available" }, catalog, dataAsOf: null, ai: { phase: "error", message: "x" } } as never), null);
  // closedLines stays for the plan; still open no longer drops closed lines (won back is taken off instead).
  assert.deepEqual([...closedLines({ "finding:buy_box": "buy_box" }, () => true)], ["buy_box"]);
});

test("the series starts at $0 on the tracking day and ends today, empty or not", () => {
  const today = new Date("2026-12-08T18:00:00Z");
  assert.deepEqual(cumulativeSeries([], today), [
    { date: "2026-12-03", mid: 0, low: 0, high: 0, added: 0 },
    { date: "2026-12-08", mid: 0, low: 0, high: 0, added: 0 },
  ]);
  const entries = progressEntries(
    [record(), record({ id: "r2", entity_key: "specs", set_at: "2026-12-05T20:00:00Z" })],
    [snap(), snap({ id: "s2", set_aside_id: "r2", done_at: "2026-12-05T20:00:00Z", monthly_low: 1, monthly_mid: 2, monthly_high: 3 })],
    windowOf,
  );
  const series = cumulativeSeries(entries, today);
  assert.deepEqual(series.map((p) => [p.date, p.mid, p.added]), [
    ["2026-12-03", 0, 0],
    ["2026-12-05", 2002, 2],
    ["2026-12-08", 2002, 0],
  ]);
});

test("a carried estimate opens its trail with the register's sources", () => {
  const result = snapshotEstimate(snap());
  assert.ok(result);
  assert.equal(result.label, "analyst estimate");
  assert.deepEqual(result.range, { low: 1000, mid: 2000, high: 3500 });
  assert.equal(result.trail.formula, "The yearly figure divided by 12.");
  assert.equal(result.trail.benchmarks[0]?.id, "buy_box_lost_share");
  assert.ok(result.trail.sources.length > 0);
  assert.equal(snapshotEstimate(snap({ reason_code: "no_estimate", monthly_low: null, monthly_mid: null, monthly_high: null, trail: {} })), null);
  assert.equal(snapshotEstimate(null), null);
});

test("Progress copy keeps the brand voice and says analyst estimate", () => {
  const strings = Object.values(copy).filter((v): v is string => typeof v === "string");
  strings.push(
    copy.wonBackTip({ low: 0, mid: 0, high: 0, priced: 0, total: 0 }),
    copy.stillOpenTip({ low: 1, mid: 2, high: 3, priced: 1, total: 2 }),
    copy.notAddedTip("map_leakage"),
    copy.notAddedTip("ai_unbranded"),
    copy.notAddedTip("buy_box"),
  );
  for (const text of strings) {
    assert.doesNotMatch(text, /—|\b(?:isn't|don't|can't|won't|it's|doesn't)\b/i, text);
  }
  assert.equal(copy.ANALYST_ESTIMATE_WORD, "analyst estimate");
  assert.equal(copy.LIST_EMPTY, "No Done items since Dec 3, 2026.");
  assert.equal(copy.monthText({ mid: 0 }), "$0");
});

test("the Progress tab is wired, custom tooltips only, and each TSX file stays at or under 400 lines", () => {
  const root = new URL("..", import.meta.url);
  const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");
  assert.match(read("components/v3/build-live-spokes.tsx"), /roadmap:\s*\{[\s\S]*1:\s*\([^)]*\)\s*=>\s*<RoadmapProgressPanel/);
  for (const file of ["RoadmapProgressPanel.tsx", "ProgressChart.tsx", "ProgressDoneList.tsx", "TrailButton.tsx"]) {
    const text = read(`components/v3/live/progress/${file}`);
    assert.doesNotMatch(text, /<[a-z]+\b[^>]*\stitle=/, file);
    assert.ok(text.split("\n").length <= 400, file);
  }
  assert.match(read("lib/roadmap/progress-read.ts"), /export async function readDoneProgress/);
});
