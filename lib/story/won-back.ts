/**
 * ST-09 ledger for the Summary story (Brian Magazu, 8 Dec 2026, answer 4), on the same rules as
 * Roadmap · Progress (PR 423, Worker 37.7; docs/benchmark-register.md "Roadmap Progress figures"),
 * so the two screens show the same figures. Kept apart from that branch's code so the PM can join
 * them into one helper once both land. Both figures are a month, labeled analyst estimate, under the
 * approved overlap rules:
 *   Still open    Phase 1 rebuilt from its listing-fix lines whose to-do is not Done or set aside,
 *                 divided by 12. MAP is never added (rule 2); AI slices, pages and Actuation are
 *                 never added (rule 6). The AI Search lines (8, 9) are not in it for now.
 *   Won back      the monthly estimate each Done item carried when it was marked Done (decision
 *                 194), counting Phase 1 lines only and each line once (its newest Done). Counting
 *                 starts 3 Dec 2026 (decision 202). Test records (note "test") are left out.
 * Pure: the read is lib/story/ledger-read.ts.
 */

import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { perMonth } from "@/lib/estimates/monthly";
import { PHASE_1_LINES, rollupPhase1 } from "@/lib/estimates/rollup";
import type { EstimateResult } from "@/lib/estimates/types";
import { FIX_ROW_LINES } from "@/lib/fender-canvas/action-items-fix-list";
import { currentSnapshot, type DoneEstimateSnapshotRow } from "@/lib/set-aside/done-estimate";

/** The day public.done_estimate_snapshots was applied to production (decision 202). */
export const LEDGER_TRACKING_START = "2026-12-03";

/** A Done record as canvas_issue_set_asides returns it (the fields the ledger needs). */
export type LedgerDoneRecord = { id: string; status: string; outcome: string; note: string | null; set_at: string };

/** A Done whose note is "test" (alone or as its first word, any case) is a test record. */
export const isTestDone = (record: Pick<LedgerDoneRecord, "note">) => /^\s*test\b/i.test(record.note ?? "");

/** An open Done (not reopened, not set aside), on or after tracking began, and not a test. */
export function countsForLedger(record: LedgerDoneRecord, since = LEDGER_TRACKING_START): boolean {
  if (record.status !== "active" || record.outcome !== "done" || isTestDone(record)) return false;
  const at = Date.parse(record.set_at);
  return Number.isFinite(at) && at >= Date.parse(`${since}T00:00:00Z`);
}

export type WonBack = {
  /** Monthly middle, low and high of the Done items that add. */
  mid: number;
  low: number;
  high: number;
  /** Done items whose estimate adds, and every counted Done item. */
  priced: number;
  done: number;
};

const PHASE_1 = new Set<string>(PHASE_1_LINES);

/** Won back to date: Phase 1 lines only, each line once (the newest Done of it). $0 with none. */
export function wonBackTotal(records: readonly LedgerDoneRecord[], rows: readonly DoneEstimateSnapshotRow[], since = LEDGER_TRACKING_START): WonBack {
  const total: WonBack = { mid: 0, low: 0, high: 0, priced: 0, done: 0 };
  const seen = new Set<string>();
  const counted = records.filter((r) => countsForLedger(r, since)).sort((a, b) => Date.parse(b.set_at) - Date.parse(a.set_at));
  for (const record of counted) {
    total.done += 1;
    const snap = currentSnapshot(rows, record);
    const line = snap?.estimate_line ?? null;
    if (!snap || snap.reason_code || snap.monthly_mid == null || snap.monthly_low == null || snap.monthly_high == null) continue;
    if (!line || !PHASE_1.has(line) || seen.has(line)) continue;
    const [low, mid, high] = [Number(snap.monthly_low), Number(snap.monthly_mid), Number(snap.monthly_high)];
    if (![low, mid, high].every(Number.isFinite)) continue;
    seen.add(line);
    total.priced += 1;
    total.mid += mid;
    total.low += low;
    total.high += high;
  }
  return total;
}

/** The estimate lines whose plan item is Done or set aside. */
export function closedLines(isClosed: (itemId: string) => boolean): Set<string> {
  return new Set(Object.entries(FIX_ROW_LINES).filter(([itemId]) => isClosed(itemId)).map(([, line]) => line));
}

/** Still open, a month: Phase 1 rebuilt from the lines not closed. Null when Phase 1 has no figure. */
export function stillOpenResult(est: Pick<ClientEstimates, "phase1" | "catalog" | "dataAsOf">, closed: ReadonlySet<string> = new Set()): EstimateResult | null {
  const parts = (est.phase1.parts ?? []).filter((part) => part.range);
  if (!parts.length) return null;
  const open = parts.filter((part) => !closed.has(part.lineId));
  return perMonth(rollupPhase1(open, est.catalog, est.dataAsOf), {
    title: "Still open, a month",
    formulaLead: "Phase 1 from the listing fixes not marked Done or set aside, divided by 12.",
  });
}
