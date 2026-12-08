"use client";

import { useEffect, useState } from "react";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import { activeSetAsideClientKey } from "@/lib/set-aside/keys";
import type { DoneEstimateSnapshotRow } from "@/lib/set-aside/done-estimate";
import { PROGRESS_TRACKING_START, type ProgressDoneRecord } from "@/lib/roadmap/progress";

/* The Done records and their estimate snapshots for one client (S-03 Progress, Worker 37.7).
   Kept in its own file with one small exported function so the story column's Summary ledger
   (ST-01 / ST-09, Worker 37.6) can read the same records through it later.

   Reads run with the signed-in viewer's token (getPublicCanvasSupabase): canvas_issue_set_asides
   and public.done_estimate_snapshots both let a member read only their own client's rows (1.6
   lockdown; migration 20261203120000). Only open Dones on or after the tracking day are fetched;
   lib/roadmap/progress.ts drops test records and joins each Done to its current snapshot. */

export type DoneProgressRead =
  | { phase: "loading" }
  | { phase: "ready"; records: ProgressDoneRecord[]; snapshots: DoneEstimateSnapshotRow[] }
  | { phase: "error"; message: string };

const RECORD_COLUMNS = "id,client_key,check_key,entity_key,entity_label,status,outcome,note,set_at";

/** Reads every open Done record since tracking began, and their snapshots, for one client. */
export async function readDoneProgress(clientKey: string, since = PROGRESS_TRACKING_START): Promise<DoneProgressRead> {
  try {
    const db = getPublicCanvasSupabase();
    const [records, snapshots] = await Promise.all([
      db
        .from("canvas_issue_set_asides")
        .select(RECORD_COLUMNS)
        .eq("client_key", clientKey)
        .eq("outcome", "done")
        .eq("status", "active")
        .gte("set_at", `${since}T00:00:00Z`)
        .order("set_at", { ascending: false })
        .limit(1000),
      db
        .from("done_estimate_snapshots")
        .select("*")
        .eq("client_key", clientKey)
        .gte("done_at", `${since}T00:00:00Z`)
        .order("captured_at", { ascending: false })
        .limit(2000),
    ]);
    const error = records.error ?? snapshots.error;
    if (error) return { phase: "error", message: error.message };
    return {
      phase: "ready",
      records: (records.data ?? []) as ProgressDoneRecord[],
      snapshots: (snapshots.data ?? []) as DoneEstimateSnapshotRow[],
    };
  } catch (thrown) {
    return { phase: "error", message: (thrown as { message?: string } | null)?.message ?? "unknown error" };
  }
}

/** The active client's Done progress, read once per mount. */
export function useDoneProgress(): DoneProgressRead {
  const [read, setRead] = useState<DoneProgressRead>({ phase: "loading" });
  useEffect(() => {
    let live = true;
    void readDoneProgress(activeSetAsideClientKey()).then((next) => {
      if (live) setRead(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return read;
}
