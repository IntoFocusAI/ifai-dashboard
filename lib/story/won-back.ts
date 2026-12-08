/**
 * ST-09 won back to date, for the Summary ledger (Brian Magazu, 8 Dec 2026, answer 4): the
 * analyst estimate each Done item carried when it was marked Done (decision 194,
 * public.done_estimate_snapshots), summed over the open Done records. $0 until an item with an
 * estimate is marked Done. Pure: the read is in components/v3/story/useWonBack.ts.
 */

import { currentSnapshot, type DoneEstimateSnapshotRow, type DoneRecord } from "@/lib/set-aside/done-estimate";

export type WonBack = {
  /** Monthly middle, low and high, summed over Done items that carried an estimate. */
  mid: number;
  low: number;
  high: number;
  /** Done items with a saved estimate, and every open Done record. */
  priced: number;
  done: number;
};

export function wonBackTotal(records: readonly DoneRecord[], rows: readonly DoneEstimateSnapshotRow[]): WonBack {
  const total: WonBack = { mid: 0, low: 0, high: 0, priced: 0, done: 0 };
  for (const record of records) {
    if (record.status !== "active" || record.outcome !== "done") continue;
    total.done += 1;
    const snap = currentSnapshot(rows, record);
    if (!snap || snap.monthly_mid == null) continue;
    total.priced += 1;
    total.mid += Number(snap.monthly_mid);
    total.low += Number(snap.monthly_low ?? snap.monthly_mid);
    total.high += Number(snap.monthly_high ?? snap.monthly_mid);
  }
  return total;
}
