"use client";

import { useEffect, useState } from "react";
import { activeSetAsideClientKey } from "@/lib/set-aside/keys";
import type { DoneEstimateSnapshotRow, DoneRecord } from "@/lib/set-aside/done-estimate";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import { wonBackTotal, type WonBack } from "@/lib/story/won-back";

export type WonBackRead = "loading" | { error: string } | WonBack;

/** Reads the open Done records and their saved estimates (row-level security: the viewer's client only). */
async function readWonBack(clientKey: string): Promise<WonBack | { error: string }> {
  const db = getPublicCanvasSupabase();
  const records = await db
    .from("canvas_issue_set_asides")
    .select("id,status,outcome,set_at")
    .eq("client_key", clientKey)
    .eq("status", "active")
    .eq("outcome", "done");
  if (records.error) return { error: records.error.message };
  const done = (records.data ?? []) as DoneRecord[];
  if (!done.length) return wonBackTotal([], []);
  const snaps = await db.from("done_estimate_snapshots").select("*").in("set_aside_id", done.map((r) => r.id));
  if (snaps.error) return { error: snaps.error.message };
  return wonBackTotal(done, (snaps.data ?? []) as DoneEstimateSnapshotRow[]);
}

export function useWonBack(): WonBackRead {
  const [read, setRead] = useState<WonBackRead>("loading");
  useEffect(() => {
    let cancelled = false;
    readWonBack(activeSetAsideClientKey())
      .catch((error: unknown) => ({ error: error instanceof Error ? error.message : "The Done records did not load." }))
      .then((result) => {
        if (!cancelled) setRead(result);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return read;
}
