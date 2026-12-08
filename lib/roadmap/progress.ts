import { ALL_BENCHMARKS } from "@/lib/estimates/benchmarks";
import type { Benchmark, BenchmarkSource, EstimateLineId, EstimateResult, SalesSourceSplit } from "@/lib/estimates/types";
import type { PlanItem, PlanPhase } from "@/lib/fender-canvas/roadmap-plan";
import { currentSnapshot, type DoneEstimateSnapshotRow, type DoneEstimateTrail } from "@/lib/set-aside/done-estimate";

/* Roadmap · Progress (S-03, Worker 37.7): the work completed and the analyst estimate each Done
   item carried when it was marked Done (decision 194), against what is still open on the plan.
   Pure helpers only; the database read is lib/roadmap/progress-read.ts.

   Won back to date = the sum of the monthly estimates the current Done items carried (ST-09).
   Still open = the sum of the monthly estimates of the Roadmap items not Done or set aside, the
   same per-item figures (Priorities' "$X a month"), so an item moves from one figure to the other
   when it is marked Done. Neither applies the rollup overlap rules: both are sums of the figures
   the items showed. ST-10's observed results are LATER and not read here. */

/** The day public.done_estimate_snapshots was applied to production (decision 202). Counting starts here. */
export const PROGRESS_TRACKING_START = "2026-12-03";

/** A Done record as canvas_issue_set_asides returns it (the fields Progress needs). */
export type ProgressDoneRecord = {
  id: string;
  client_key: string;
  check_key: string;
  entity_key: string;
  entity_label: string | null;
  status: string;
  outcome: string;
  note: string | null;
  set_at: string;
};

/** The window a Done item sits in: its plan phase, or "other" when the current plan does not hold it. */
export type ProgressWindow = PlanPhase | "other";

export type ProgressEntry = {
  record: ProgressDoneRecord;
  label: string;
  doneAt: string;
  /** The current snapshot, or null when the Done saved none (a failed save). */
  snapshot: DoneEstimateSnapshotRow | null;
  /** The monthly estimate it carried (mid, low, high); null when it carried none. */
  monthly: { low: number; mid: number; high: number } | null;
  window: ProgressWindow;
};

/**
 * Test records stay out of every client figure. A Done whose note is "test" (alone, or as its first
 * word, any case) is a test: the only Done records on production are test ones of that form
 * (decision 202). Tests and the populated screenshot use fixtures, never these rows.
 */
export function isTestDoneRecord(record: Pick<ProgressDoneRecord, "note">): boolean {
  return /^\s*test\b/i.test(record.note ?? "");
}

/** An open Done (not reopened, not set aside) marked on or after tracking began, and not a test. */
export function countsForProgress(record: ProgressDoneRecord, since = PROGRESS_TRACKING_START): boolean {
  if (record.status !== "active" || record.outcome !== "done") return false;
  if (isTestDoneRecord(record)) return false;
  const at = Date.parse(record.set_at);
  return Number.isFinite(at) && at >= Date.parse(`${since}T00:00:00Z`);
}

/** The monthly range a snapshot carried, or null when it stored none (no_estimate, not_available). */
export function snapshotMonthly(row: DoneEstimateSnapshotRow | null): ProgressEntry["monthly"] {
  if (!row || row.reason_code || row.monthly_mid == null || row.monthly_low == null || row.monthly_high == null) return null;
  const [low, mid, high] = [Number(row.monthly_low), Number(row.monthly_mid), Number(row.monthly_high)];
  return [low, mid, high].every(Number.isFinite) ? { low, mid, high } : null;
}

/**
 * Each counted Done record with its current snapshot and its window: the phase of the plan item
 * with the same key (Priorities and the Roadmap share one record per item), else "other".
 * Newest first.
 */
export function progressEntries(
  records: readonly ProgressDoneRecord[],
  snapshots: readonly DoneEstimateSnapshotRow[],
  windowOf: (record: ProgressDoneRecord) => PlanPhase | null,
  since = PROGRESS_TRACKING_START,
): ProgressEntry[] {
  return records
    .filter((record) => countsForProgress(record, since))
    .map((record): ProgressEntry => {
      const snapshot = currentSnapshot(snapshots, record);
      return {
        record,
        label: record.entity_label?.trim() || record.entity_key,
        doneAt: record.set_at,
        snapshot,
        monthly: snapshotMonthly(snapshot),
        window: windowOf(record) ?? "other",
      };
    })
    .sort((a, b) => Date.parse(b.doneAt) - Date.parse(a.doneAt));
}

export type ProgressSum = {
  low: number;
  mid: number;
  high: number;
  /** Items that carried an estimate (N) of all items counted (M). */
  priced: number;
  total: number;
};

/** Won back to date: the estimates of the counted Done items added up. $0 with none. */
export function wonBack(entries: readonly Pick<ProgressEntry, "monthly">[]): ProgressSum {
  const sum: ProgressSum = { low: 0, mid: 0, high: 0, priced: 0, total: entries.length };
  for (const entry of entries) {
    if (!entry.monthly) continue;
    sum.low += entry.monthly.low;
    sum.mid += entry.monthly.mid;
    sum.high += entry.monthly.high;
    sum.priced += 1;
  }
  return sum;
}

/** Still open: the monthly estimates of the plan items on the Roadmap, added up the same way. */
export function stillOpen(items: readonly Pick<PlanItem, "inputs">[]): ProgressSum {
  const sum: ProgressSum = { low: 0, mid: 0, high: 0, priced: 0, total: items.length };
  for (const item of items) {
    const mid = item.inputs.monthly;
    if (mid == null || !Number.isFinite(mid)) continue;
    sum.mid += mid;
    sum.low += item.inputs.monthlyRange?.low ?? mid;
    sum.high += item.inputs.monthlyRange?.high ?? mid;
    sum.priced += 1;
  }
  return sum;
}

export const PROGRESS_WINDOWS: readonly ProgressWindow[] = ["days_1_30", "days_31_60", "days_61_90", "other"];

/** Done items by window, in the Roadmap's order; empty windows are left out. */
export function byWindow(entries: readonly ProgressEntry[]): Array<{ window: ProgressWindow; entries: ProgressEntry[] }> {
  return PROGRESS_WINDOWS.map((window) => ({ window, entries: entries.filter((entry) => entry.window === window) })).filter(
    (group) => group.entries.length > 0,
  );
}

export type ProgressPoint = { date: string; mid: number; low: number; high: number; added: number };

/** A UTC calendar day, "2026-12-03". */
export function dayOf(iso: string): string {
  return new Date(Date.parse(iso)).toISOString().slice(0, 10);
}

/**
 * The cumulative won-back series, one point per day with a Done, starting at $0 on the tracking day
 * and ending today, so an empty series still spans the axis.
 */
export function cumulativeSeries(entries: readonly ProgressEntry[], today: Date, since = PROGRESS_TRACKING_START): ProgressPoint[] {
  const end = today.toISOString().slice(0, 10);
  const days = new Map<string, { mid: number; low: number; high: number; added: number }>();
  for (const entry of entries) {
    const day = dayOf(entry.doneAt);
    const cur = days.get(day) ?? { mid: 0, low: 0, high: 0, added: 0 };
    cur.added += 1;
    if (entry.monthly) {
      cur.mid += entry.monthly.mid;
      cur.low += entry.monthly.low;
      cur.high += entry.monthly.high;
    }
    days.set(day, cur);
  }
  const points: ProgressPoint[] = [{ date: since, mid: 0, low: 0, high: 0, added: 0 }];
  let run = { mid: 0, low: 0, high: 0 };
  for (const day of [...days.keys()].sort()) {
    const cur = days.get(day)!;
    run = { mid: run.mid + cur.mid, low: run.low + cur.low, high: run.high + cur.high };
    if (day === since) points[0] = { date: day, ...run, added: cur.added };
    else points.push({ date: day, ...run, added: cur.added });
  }
  if (points[points.length - 1].date < end) points.push({ date: end, ...run, added: 0 });
  return points;
}

/** The benchmarks a snapshot stored, with their labels and sources from the register. */
function benchmarksOf(trail: DoneEstimateTrail): { benchmarks: Benchmark[]; sources: BenchmarkSource[] } {
  const byId = new Map(ALL_BENCHMARKS.map((b) => [b.id, b]));
  const benchmarks: Benchmark[] = [];
  const sources = new Map<string, BenchmarkSource>();
  for (const stored of trail.benchmarks ?? []) {
    const known = byId.get(stored.id);
    if (!known) continue;
    benchmarks.push({ ...known, low: stored.low, mid: stored.mid, high: stored.high });
    for (const source of known.sources) sources.set(source.id, source);
  }
  return { benchmarks, sources: [...sources.values()] };
}

/**
 * The trail a Done item carried, rebuilt from its snapshot so it opens in the same drawer as every
 * other estimate (inputs, formula, confidence, sources). Listings were counted, not copied, so the
 * drawer shows no listing rows. Null when the snapshot stored no estimate or no trail.
 */
export function snapshotEstimate(row: DoneEstimateSnapshotRow | null): EstimateResult | null {
  const monthly = snapshotMonthly(row);
  const trail = row?.trail as DoneEstimateTrail | undefined;
  if (!row || !monthly || !trail || !("formula" in trail)) return null;
  const { benchmarks, sources } = benchmarksOf(trail);
  const coverage = trail.coverage;
  return {
    lineId: (row.estimate_line ?? "phase_1") as EstimateLineId,
    status: "estimated",
    range: monthly,
    label: "analyst estimate",
    asterisk: Boolean(trail.asterisk),
    countsInTotal: true,
    rangeOnly: row.range_only,
    trail: {
      lineId: (row.estimate_line ?? "phase_1") as EstimateLineId,
      title: trail.title,
      means: trail.means,
      formula: trail.formula,
      inputs: trail.inputs ?? [],
      coverage: { ...coverage, partial: coverage.notAvailable > 0, tooltip: null },
      salesSources: {} as SalesSourceSplit,
      benchmarks,
      sources,
      confidence: trail.confidence as EstimateResult["trail"]["confidence"],
      confidenceReason: trail.confidenceReason,
      notes: trail.notes ?? [],
      listings: [],
    },
  };
}
