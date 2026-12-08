import { ALL_BENCHMARKS } from "@/lib/estimates/benchmarks";
import type { EstimateListingRow, EstimateResult, EstimateTrailInput } from "@/lib/estimates/types";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";

/* The estimate a to-do carried when it was marked Done (Worker 35.3, approved by Brian Magazu
   3 Dec 2026). Estimates are recalculated live, so without this the figure at completion is lost.
   Groundwork for S-03 Progress, ST-09 (won-back ledger) and ST-10 (fix results); no screen reads it.

   Stored in public.done_estimate_snapshots through public.save_done_estimate_snapshot
   (migration 20261203120000). One row per Done: a reopen and Done again appends a row, and the
   newest row for an open Done is the current one. Saving runs after the Done has succeeded and
   never blocks or fails it; a failure is logged.

   Amounts are a month, as the item showed them (Priorities' "$25.1K a month", analyst estimate).
   An item that showed no approved estimate stores null amounts with reason no_estimate, and one
   whose figure read Not available* stores reason not_available, so the gap is explicit. */

export type DoneEstimateReason = "no_estimate" | "not_available";

/** What the trail ("Calculation") showed, kept with the snapshot. Listings are counted, not copied. */
export type DoneEstimateTrail = {
  title: string;
  means: string;
  formula: string;
  label: "analyst estimate";
  asterisk: boolean;
  status: EstimateResult["status"];
  inputs: EstimateTrailInput[];
  benchmarks: Array<{ id: string; low: number; mid: number; high: number; basis: string }>;
  coverage: { total: number; measured: number; estimated: number; notAvailable: number; sentence: string };
  confidence: string;
  confidenceReason: string;
  listingCount: number;
  notes: string[];
  /** Set when the range could not be stored as low, mid, high in order (it is then not_available). */
  invalidRange?: { low: number; mid: number; high: number };
};

export type DoneEstimateSnapshot = {
  monthlyLow: number | null;
  monthlyMid: number | null;
  monthlyHigh: number | null;
  rangeOnly: boolean;
  /** EstimateLineId of the figure, e.g. buy_box or ai_unbranded. Null when the item showed none. */
  estimateLine: string | null;
  reasonCode: DoneEstimateReason | null;
  trail: DoneEstimateTrail | Record<string, never>;
  benchmarkVersion: string;
};

/** A row of public.done_estimate_snapshots, as PostgREST returns it. */
export type DoneEstimateSnapshotRow = {
  id: string;
  set_aside_id: string;
  client_key: string;
  check_key: string;
  entity_key: string;
  done_at: string;
  monthly_low: number | null;
  monthly_mid: number | null;
  monthly_high: number | null;
  range_only: boolean;
  estimate_line: string | null;
  reason_code: DoneEstimateReason | null;
  trail: DoneEstimateTrail | Record<string, never>;
  benchmark_version: string | null;
  captured_by_user_id: string | null;
  captured_at: string;
};

/** The Done record fields the read helper needs (a row of canvas_issue_set_asides). */
export type DoneRecord = { id: string; status: string; outcome: string; set_at: string };

/** Short stable hash (FNV-1a), the same idea as lib/set-aside/keys.ts. */
function fnv(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * The benchmark register version: a hash of every benchmark's id, low, mid, high and basis in
 * lib/estimates/benchmarks.ts (kept equal to docs/benchmark-register.md by its test). It changes
 * whenever a benchmark value changes, so a snapshot says which register produced its figure.
 */
export const BENCHMARK_REGISTER_VERSION = `bm-${fnv(
  JSON.stringify(ALL_BENCHMARKS.map((b) => [b.id, b.low, b.mid, b.high, b.basis])),
)}`;

const MAX_INPUTS = 60;
const MAX_NOTES = 20;

function trailOf(result: EstimateResult): DoneEstimateTrail {
  const { trail } = result;
  return {
    title: trail.title,
    means: trail.means,
    formula: trail.formula,
    label: "analyst estimate",
    asterisk: result.asterisk,
    status: result.status,
    inputs: trail.inputs.slice(0, MAX_INPUTS),
    benchmarks: trail.benchmarks.map((b) => ({ id: b.id, low: b.low, mid: b.mid, high: b.high, basis: b.basis })),
    coverage: {
      total: trail.coverage.total,
      measured: trail.coverage.measured,
      estimated: trail.coverage.estimated,
      notAvailable: trail.coverage.notAvailable,
      sentence: trail.coverage.sentence,
    },
    confidence: trail.confidence,
    confidenceReason: trail.confidenceReason,
    listingCount: trail.listings.length,
    notes: trail.notes.slice(0, MAX_NOTES),
  };
}

function ordered(range: { low: number; mid: number; high: number }): boolean {
  const values = [range.low, range.mid, range.high];
  return values.every((v) => Number.isFinite(v)) && range.low >= 0 && range.low <= range.mid && range.mid <= range.high;
}

/**
 * The snapshot for the figure an item showed, a month. Pass the item's EstimateResult as shown
 * (Priorities: whyFigure.trail), or null when the item showed no approved estimate.
 */
export function buildDoneEstimateSnapshot(shown: EstimateResult | null | undefined): DoneEstimateSnapshot {
  const base = { rangeOnly: false, benchmarkVersion: BENCHMARK_REGISTER_VERSION };
  if (!shown) {
    return { ...base, monthlyLow: null, monthlyMid: null, monthlyHigh: null, estimateLine: null, reasonCode: "no_estimate", trail: {} };
  }
  const trail = trailOf(shown);
  const range = shown.status === "estimated" ? shown.range : null;
  if (!range || !ordered(range)) {
    return {
      ...base,
      rangeOnly: Boolean(shown.rangeOnly),
      monthlyLow: null,
      monthlyMid: null,
      monthlyHigh: null,
      estimateLine: shown.lineId,
      reasonCode: "not_available",
      trail: range ? { ...trail, invalidRange: { ...range } } : trail,
    };
  }
  return {
    ...base,
    rangeOnly: Boolean(shown.rangeOnly),
    monthlyLow: range.low,
    monthlyMid: range.mid,
    monthlyHigh: range.high,
    estimateLine: shown.lineId,
    reasonCode: null,
    trail,
  };
}

/**
 * The figure one listing row showed (its own range from the line's listings), as an EstimateResult,
 * so a Done on a table row saves what the row showed, through the same snapshot as Priorities.
 * Null when there is no line to read yet. A listing with no range reads not_available, as its cell
 * does (Not available*), never a made-up figure.
 */
export function listingRowEstimate(
  line: EstimateResult | null | undefined,
  row: EstimateListingRow | null | undefined,
): EstimateResult | null {
  if (!line) return null;
  const trail = { ...line.trail, listings: row ? [row] : [] };
  if (row?.range) return { ...line, status: "estimated", range: row.range, trail };
  return { ...line, status: "not_available", range: null, trail };
}

/** Arguments for public.save_done_estimate_snapshot. */
export function snapshotRpcArgs(clientKey: string, checkKey: string, entityKey: string, snapshot: DoneEstimateSnapshot) {
  return {
    p_client_key: clientKey,
    p_check_key: checkKey,
    p_entity_key: entityKey,
    p_monthly_low: snapshot.monthlyLow,
    p_monthly_mid: snapshot.monthlyMid,
    p_monthly_high: snapshot.monthlyHigh,
    p_estimate_line: snapshot.estimateLine,
    p_reason_code: snapshot.reasonCode,
    p_trail: snapshot.trail,
    p_benchmark_version: snapshot.benchmarkVersion,
    p_range_only: snapshot.rangeOnly,
  };
}

export type RpcCall = (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { message?: string } | null }>;

export type SnapshotResult = { ok: true } | { ok: false; error: string };

/** Saves the snapshot. Never throws: a failure is logged and returned. */
export async function saveDoneEstimateSnapshot(rpc: RpcCall, args: ReturnType<typeof snapshotRpcArgs>): Promise<SnapshotResult> {
  let error: string | null = null;
  try {
    const result = await rpc("save_done_estimate_snapshot", args);
    if (result.error) error = result.error.message?.trim() || "unknown error";
  } catch (thrown) {
    error = (thrown as { message?: string } | null)?.message?.trim() || "unknown error";
  }
  if (error === null) return { ok: true };
  console.warn(`Done was saved; its estimate snapshot was not (${args.p_check_key} ${args.p_entity_key}): ${error}`);
  return { ok: false, error };
}

/**
 * Runs the Done, then, only when it succeeded, starts the snapshot without waiting for it. The
 * Done's result is returned as it was: a snapshot that fails, rejects or throws never changes it.
 */
export async function markDoneThenSnapshot<T extends { ok: boolean }>(
  done: () => Promise<T>,
  snapshot: () => Promise<unknown>,
): Promise<T> {
  const result = await done();
  if (result.ok) {
    void Promise.resolve()
      .then(snapshot)
      .catch((thrown: unknown) => {
        console.warn(`Done was saved; its estimate snapshot was not: ${(thrown as { message?: string } | null)?.message ?? thrown}`);
      });
  }
  return result;
}

/**
 * The current snapshot for a Done record: the newest row for this record whose done_at is the
 * record's set_at, while the record is an open Done. Null for a reopened or set-aside record, or a
 * Done with no snapshot. Older rows (earlier Dones before a reopen) stay in the table as history.
 */
export function currentSnapshot(
  rows: readonly DoneEstimateSnapshotRow[],
  record: DoneRecord,
): DoneEstimateSnapshotRow | null {
  if (record.status !== "active" || record.outcome !== "done") return null;
  const doneAt = Date.parse(record.set_at);
  if (Number.isNaN(doneAt)) return null;
  let best: DoneEstimateSnapshotRow | null = null;
  for (const row of rows) {
    if (row.set_aside_id !== record.id || Date.parse(row.done_at) !== doneAt) continue;
    if (!best || Date.parse(row.captured_at) > Date.parse(best.captured_at)) best = row;
  }
  return best;
}

/** Reads the current snapshot for a Done record (for S-03 Progress and ST-09). Null when none or on error. */
export async function readDoneEstimateSnapshot(record: DoneRecord): Promise<DoneEstimateSnapshotRow | null> {
  if (record.status !== "active" || record.outcome !== "done") return null;
  try {
    const { data, error } = await getPublicCanvasSupabase()
      .from("done_estimate_snapshots")
      .select("*")
      .eq("set_aside_id", record.id)
      .order("done_at", { ascending: false })
      .order("captured_at", { ascending: false })
      .limit(20);
    if (error) return null;
    return currentSnapshot((data ?? []) as DoneEstimateSnapshotRow[], record);
  } catch {
    return null;
  }
}
