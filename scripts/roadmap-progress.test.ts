// Worker 37.7: Roadmap · Progress (S-03). Won back, still open, windows, test-record exclusion, the series.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { DoneEstimateSnapshotRow } from "../lib/set-aside/done-estimate.ts";
import {
  PROGRESS_TRACKING_START,
  byWindow,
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

test("won back adds the monthly estimates the Done items carried; N of M counts items with none", () => {
  const records = [
    record(),
    record({ id: "r2", entity_key: "specs", entity_label: "Add specs", set_at: "2026-12-06T10:00:00Z" }),
    record({ id: "r3", entity_key: "B0TEST", check_key: "buy_box_asin", entity_label: null, set_at: "2026-12-06T12:00:00Z" }),
    record({ id: "r4", note: "test", set_at: "2026-12-07T12:00:00Z" }),
  ];
  const snapshots = [
    snap(),
    snap({ id: "s2", set_aside_id: "r2", entity_key: "specs", done_at: "2026-12-06T10:00:00Z", monthly_low: 500, monthly_mid: 800, monthly_high: 1200 }),
    snap({ id: "s3", set_aside_id: "r3", entity_key: "B0TEST", done_at: "2026-12-06T12:00:00Z", monthly_low: null, monthly_mid: null, monthly_high: null, reason_code: "no_estimate", estimate_line: null, trail: {} }),
    snap({ id: "s4", set_aside_id: "r4", done_at: "2026-12-07T12:00:00Z", monthly_mid: 99999, monthly_high: 99999 }),
  ];
  const entries = progressEntries(records, snapshots, windowOf);
  assert.deepEqual(entries.map((e) => e.record.id), ["r3", "r2", "r1"]);
  assert.equal(entries[0].label, "B0TEST");
  const sum = wonBack(entries);
  assert.deepEqual(sum, { low: 1500, mid: 2800, high: 4700, priced: 2, total: 3 });
  assert.deepEqual(wonBack([]), { low: 0, mid: 0, high: 0, priced: 0, total: 0 });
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

test("still open adds the plan items' monthly estimates and their ranges", () => {
  const items = [
    { inputs: { monthly: 1000 } },
    { inputs: { monthly: 400, monthlyRange: { low: 100, high: 900, asterisk: true } } },
    { inputs: { monthly: null } },
  ] as never[];
  assert.deepEqual(stillOpen(items), { low: 1100, mid: 1400, high: 1900, priced: 2, total: 3 });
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
  strings.push(copy.wonBackTip({ low: 0, mid: 0, high: 0, priced: 0, total: 0 }), copy.stillOpenTip({ low: 1, mid: 2, high: 3, priced: 1, total: 2 }));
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
  for (const file of ["RoadmapProgressPanel.tsx", "ProgressChart.tsx", "ProgressDoneList.tsx"]) {
    const text = read(`components/v3/live/progress/${file}`);
    assert.doesNotMatch(text, /<[a-z]+\b[^>]*\stitle=/, file);
    assert.ok(text.split("\n").length <= 400, file);
  }
  assert.match(read("lib/roadmap/progress-read.ts"), /export async function readDoneProgress/);
});
