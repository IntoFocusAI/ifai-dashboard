"use client";

import { useEffect, useState } from "react";
import { loadStoredRunCopy } from "@/lib/ai-search/stored-run-copy-action";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";

/** What the stored copy holds for this viewer: still loading, the runs, or none for this viewer. */
export type StoredRunCopy = { phase: "loading" } | { phase: "ready"; snapshots: AiSearchSnapshot[] };

let pending: Promise<AiSearchSnapshot[]> | null = null;

/** One server read per page: the copy is fixed, so every caller shares it. A failed read counts as empty. */
function fetchCopy(): Promise<AiSearchSnapshot[]> {
  pending ??= loadStoredRunCopy().then(
    (snapshots) => snapshots ?? [],
    () => [],
  );
  return pending;
}

/**
 * The stored review runs, read from the server only when `enabled`. They used to be bundled into
 * the browser code; now only a viewer who may open their client receives them (X-16).
 */
export function useStoredRunCopy(enabled: boolean): StoredRunCopy {
  const [snapshots, setSnapshots] = useState<AiSearchSnapshot[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchCopy().then((loaded) => {
      if (!cancelled) setSnapshots(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return snapshots ? { phase: "ready", snapshots } : { phase: "loading" };
}

/** One stored run, or null while loading or when the copy does not hold it. */
export function storedRunFrom(copy: StoredRunCopy, runId: string | null | undefined): AiSearchSnapshot | null {
  if (copy.phase !== "ready" || !runId) return null;
  return copy.snapshots.find((snapshot) => snapshot.run.audit_run_id === runId) ?? null;
}
