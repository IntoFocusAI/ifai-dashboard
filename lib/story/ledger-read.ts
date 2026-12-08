"use client";

import type { DoneEstimateSnapshotRow } from "@/lib/set-aside/done-estimate";
import { LEDGER_TRACKING_START, wonBackTotal, type LedgerDoneRecord, type WonBack } from "@/lib/story/won-back";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";

/**
 * The Summary ledger's one read: the client's open Done records since tracking began and their
 * estimate snapshots, summed by wonBackTotal. The same records and filters as Roadmap · Progress
 * (PR 423, lib/roadmap/progress-read.ts), in its own file so the PM can join the two reads later.
 * Row-level security: a member reads only their own client's rows.
 */
export async function readWonBack(clientKey: string, since = LEDGER_TRACKING_START): Promise<WonBack | { error: string }> {
  try {
    const db = getPublicCanvasSupabase();
    const [records, snapshots] = await Promise.all([
      db
        .from("canvas_issue_set_asides")
        .select("id,status,outcome,note,set_at")
        .eq("client_key", clientKey)
        .eq("outcome", "done")
        .eq("status", "active")
        .gte("set_at", `${since}T00:00:00Z`)
        .limit(1000),
      db.from("done_estimate_snapshots").select("*").eq("client_key", clientKey).gte("done_at", `${since}T00:00:00Z`).limit(2000),
    ]);
    const error = records.error ?? snapshots.error;
    if (error) return { error: error.message };
    return wonBackTotal((records.data ?? []) as LedgerDoneRecord[], (snapshots.data ?? []) as DoneEstimateSnapshotRow[], since);
  } catch (thrown) {
    return { error: (thrown as { message?: string } | null)?.message ?? "unknown error" };
  }
}
