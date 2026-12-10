import { ALL_BENCHMARKS } from "@/lib/estimates/benchmarks";
import { perMonth } from "@/lib/estimates/monthly";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { PHASE_1_LINES, rollupMeasuredTotal } from "@/lib/estimates/rollup";
import type { Benchmark, BenchmarkSource, EstimateLineId, EstimateResult, SalesSourceSplit } from "@/lib/estimates/types";
import type { PlanPhase } from "@/lib/fender-canvas/roadmap-plan";
import { currentSnapshot, type DoneEstimateSnapshotRow, type DoneEstimateTrail } from "@/lib/set-aside/done-estimate";

/* Roadmap · Progress (S-03, Worker 37.7): the work completed and the analyst estimate each Done
   item carried when it was marked Done (decision 194), against what is still open on the plan.
   Pure helpers only; the database read is lib/roadmap/progress-read.ts.

   Both figures follow the approved overlap rules (docs/dollar-estimates-proposal.md section 4; Brian
   Magazu, 8 Dec 2026, on PR 423), the same rules as Phase 1 and the measured total:
   - Still open = the measured total divided by 12, less won back to date (ST-01, decision 228; Brian
     Magazu, 10 Dec 2026). The measured total is Phase 1 + (line 8 + line 9) x (1 - the retailer
     share of AI sources), rollupMeasuredTotal. With nothing won back it equals the measured total
     divided by 12. The story column's Summary ledger and Roadmap · Progress both call stillOpen, so
     the two always match.
   - Won back to date = the monthly estimates the Done items carried, counting only Phase 1 lines and
     each line once (the newest Done). MAP sits beside the total (rule 2); AI slices, brand-site
     pages, Actuation and Roadmap dollars are shares of the AI lines and are never added (rule 6).
     Those rows still list the estimate they carried.
   - Low and high add the lows and the highs (rule 8).
   ST-10's observed results are LATER and not read here. */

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
  /** Won back: Done items whose estimate is added (N) of all Done items (M). Still open: open lines with a figure (N) of Phase 1 lines with a figure (M). */
  priced: number;
  total: number;
};

/** The lines whose Done estimate adds to won back: Phase 1's listing fixes (overlap rules 2 and 6). */
export const WON_BACK_LINES: ReadonlySet<string> = new Set(PHASE_1_LINES);

/**
 * Won back to date under the overlap rules: the estimates of the counted Done items on Phase 1 lines,
 * each line once (the newest Done of it; entries come newest first). $0 with none. `added` lists the
 * record ids whose estimate is in the sum.
 */
export function wonBack(entries: readonly Pick<ProgressEntry, "monthly" | "snapshot" | "record">[]): ProgressSum & { added: Set<string> } {
  const sum = { low: 0, mid: 0, high: 0, priced: 0, total: entries.length, added: new Set<string>() };
  const seen = new Set<string>();
  for (const entry of entries) {
    const line = entry.snapshot?.estimate_line ?? null;
    if (!entry.monthly || !line || !WON_BACK_LINES.has(line) || seen.has(line)) continue;
    seen.add(line);
    sum.low += entry.monthly.low;
    sum.mid += entry.monthly.mid;
    sum.high += entry.monthly.high;
    sum.priced += 1;
    sum.added.add(entry.record.id);
  }
  return sum;
}

/** The estimate lines whose plan item is Done or set aside, from the plan-item-to-line map. */
export function closedLines(lineOfItem: Readonly<Record<string, string>>, isClosed: (itemId: string) => boolean): Set<string> {
  return new Set(Object.entries(lineOfItem).filter(([itemId]) => isClosed(itemId)).map(([, line]) => line));
}

/** What still open reads: Phase 1, the AI lines when joined, and the catalog for the trail. */
export type StillOpenEstimates = Pick<ClientEstimates, "phase1" | "catalog" | "dataAsOf" | "ai">;

const AI_LINE_TITLES = "AI Search: Unbranded Discovery gap and Branded Consideration";

/**
 * The approved measured total (rollupMeasuredTotal): Phase 1 + (line 8 + line 9) x (1 - the retailer
 * share of AI sources), with lines 8 and 9 and the share exactly as the AI Search Visibility total
 * reads them. "loading" while the AI read loads. When the AI lines are not available the total is
 * Phase 1 alone, with the asterisk and a note naming the lines left out.
 */
export function measuredTotalOf(est: StillOpenEstimates): EstimateResult | "loading" {
  const ai = est.ai;
  if (ai?.phase === "loading") return "loading";
  const ready = ai?.phase === "ready" ? ai : null;
  const lineRange = (line: EstimateResult | undefined) => (line && line.status === "estimated" ? line.range : null);
  const unbranded = lineRange(ready?.unbranded);
  const branded = lineRange(ready?.branded);
  const total = rollupMeasuredTotal(est.phase1, { unbranded, branded, retailerShare: ready?.retailerShare ?? 0 }, est.catalog, est.dataAsOf);
  const missing = !unbranded || !branded;
  const aiAsterisk = Boolean((unbranded && ready?.unbranded.asterisk) || (branded && ready?.branded.asterisk));
  if (!missing && !aiAsterisk && !est.phase1.asterisk) return total;
  return {
    ...total,
    asterisk: total.asterisk || missing || aiAsterisk,
    trail: { ...total.trail, notes: [...total.trail.notes, ...(missing ? [`Not available* and left out: ${AI_LINE_TITLES}.`] : [])] },
  };
}

/** Lines with a figure (N) of the lines the measured total adds (M): Phase 1's priced lines plus the two AI lines. */
function lineCount(total: EstimateResult, est: StillOpenEstimates): { priced: number; total: number } {
  const phase1 = (est.phase1.parts ?? []).filter((part) => part.range).length;
  const ai = est.ai?.phase === "ready" ? [est.ai.unbranded, est.ai.branded].filter((line) => line.status === "estimated" && line.range).length : 0;
  return { priced: phase1 + ai, total: phase1 + 2 };
}

/**
 * Still open (ST-01, decision 228; Brian Magazu, 10 Dec 2026): the measured total divided by 12,
 * less won back to date, each of low, mid and high, never below $0. Pass won back's sum; null (its
 * read failed) takes nothing off and adds the asterisk. "loading" while the AI read loads; null when
 * neither Phase 1 nor the AI lines have a figure. The Summary ledger and Roadmap · Progress both read
 * this function, so the two always match.
 */
export function stillOpen(
  est: StillOpenEstimates,
  won: Pick<ProgressSum, "low" | "mid" | "high"> | null = { low: 0, mid: 0, high: 0 },
): { sum: ProgressSum; result: EstimateResult } | "loading" | null {
  const total = measuredTotalOf(est);
  if (total === "loading") return "loading";
  if (total.status !== "estimated" || !total.range) return null;
  const monthly = perMonth(total, {
    title: "Still open, a month",
    formulaLead: "The measured total divided by 12, less won back to date.",
  });
  const m = monthly.range ?? { low: 0, mid: 0, high: 0 };
  const off = won ?? { low: 0, mid: 0, high: 0 };
  const range = { low: Math.max(0, m.low - off.low), mid: Math.max(0, m.mid - off.mid), high: Math.max(0, m.high - off.high) };
  const result: EstimateResult = {
    ...monthly,
    range,
    asterisk: monthly.asterisk || won == null,
    trail: {
      ...monthly.trail,
      means: "Added sales in a month still to win: the measured total (every listing fix plus the AI Search lines) less what the fixes marked Done have won back.",
      inputs: [
        ...monthly.trail.inputs,
        { key: "measured_total_month", label: "Measured total, a month (mid)", value: Math.round(m.mid), unit: "usd", kind: "derived", source: "measured_total / 12", asOf: est.dataAsOf },
        { key: "won_back_month", label: "Won back to date, a month (mid)", value: won ? Math.round(won.mid) : null, unit: "usd", kind: "derived", source: "done_estimate_snapshots", asOf: est.dataAsOf },
      ],
      notes: [...monthly.trail.notes, ...(won == null ? ["Won back to date could not be read, so nothing is taken off."] : [])],
    },
  };
  return { sum: { ...range, ...lineCount(total, est) }, result };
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
 * and ending today, so an empty series still spans the axis. Pass wonBack().added so the line ends
 * at the won-back figure (overlap rules).
 */
export function cumulativeSeries(
  entries: readonly ProgressEntry[],
  today: Date,
  since = PROGRESS_TRACKING_START,
  /** Record ids whose estimate adds to won back (wonBack().added); omitted, every carried estimate adds. */
  added?: ReadonlySet<string>,
): ProgressPoint[] {
  const end = today.toISOString().slice(0, 10);
  const days = new Map<string, { mid: number; low: number; high: number; added: number }>();
  for (const entry of entries) {
    const day = dayOf(entry.doneAt);
    const cur = days.get(day) ?? { mid: 0, low: 0, high: 0, added: 0 };
    cur.added += 1;
    if (entry.monthly && (!added || added.has(entry.record.id))) {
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
