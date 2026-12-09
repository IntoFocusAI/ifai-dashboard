"use client";

import { useEffect, useMemo, useState } from "react";
import { useAiHistory } from "@/components/v3/live/ai-search/AiHistoryContext";
import { useHasAiSearchProvider } from "@/components/v3/live/ai-search/AiSearchContext";
import { useEngineGroupRead } from "@/components/v3/live/ai-search/EngineGroupScope";
import { useSummaryAiRead } from "@/components/v3/live/useSummaryAiRead";
import { catalogLoadState, useApiRunCatalog, useApiSnapshots } from "@/components/v3/live/ai-search/useApiEngineLoad";
import { afterSiteTypes } from "@/lib/ai-search/site-types";
import { loadHistorySnapshot, type HistorySnapshotResult } from "@/lib/ai-search/history-queries";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";
import { focusWindowApiRuns, focusWindowsReady, type FocusWindowsRead } from "@/lib/fender-canvas/roadmap-plan-read";
import { focusWindowRuns } from "@/lib/fender-canvas/roadmap-window";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";

/**
 * Earlier published runs, read once per run and shared by Action Items and the Roadmap. No answer
 * text, as the date-pill window reads its runs: no plan figure reads it, an evidence drawer reads
 * one answer when it opens, and a run then comes back in one request instead of page chains.
 */
const runReads = new Map<string, Promise<HistorySnapshotResult>>();

export function readPublishedRun(runId: string): Promise<HistorySnapshotResult> {
  const cached = runReads.get(runId);
  if (cached) return cached;
  const read = afterSiteTypes(getCanvasSupabase(), () => loadHistorySnapshot(getCanvasSupabase() as never, runId, { withAnswers: false })).then((result) => {
    if (result.phase === "error") runReads.delete(runId);
    return result;
  });
  runReads.set(runId, read);
  return read;
}

export type { FocusWindowsRead };

/** The published review runs of both windows, loaded; the published run itself is not read again. */
function useBatteryRuns(ids: string[] | null, published: AiSearchSnapshot | null) {
  const key = ids?.join(",") ?? "";
  const [state, setState] = useState<{ key: string; snapshots: AiSearchSnapshot[] | null; error: string | null }>({
    key: "",
    snapshots: null,
    error: null,
  });
  useEffect(() => {
    if (!ids) return;
    let cancelled = false;
    void Promise.all(
      ids.map((id) =>
        published && id === published.run.audit_run_id
          ? Promise.resolve<HistorySnapshotResult>({ phase: "ready", snapshot: published })
          : readPublishedRun(id),
      ),
    ).then((results) => {
      if (cancelled) return;
      const failed = results.find((result) => result.phase !== "ready");
      setState({
        key,
        snapshots: results.flatMap((result) => (result.phase === "ready" ? [result.snapshot] : [])),
        error: failed && "message" in failed ? failed.message : null,
      });
    });
    return () => {
      cancelled = true;
    };
    // `key` names the ids; the array itself changes on every catalog read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, published]);
  return state.key === key && ids ? state : null;
}

/**
 * The 21d windows: the last 30 days ending on the published run, and the 30 days before, each
 * read as the AI Search tabs read the last 30 days with the API runs in it (decision 7). The
 * labeled sample copy has no catalog of earlier runs, so it reads the published run alone.
 * The current window is the tabs' own read (date pill, API runs, engine switch; decision 83), so
 * an engine or question figure on Action Items and the Roadmap matches Engine Comparison and Run
 * Summary (PM29 item 7). The previous window stays the 30 days before.
 */
export function useFocusWindows(): FocusWindowsRead {
  const history = useAiHistory();
  const published = history.current.phase === "ready" ? history.current.snapshot : null;
  const end = history.windowEnd;
  const noRun = history.current.phase === "no-run";
  const runs = useMemo(() => {
    if (history.source !== "live" || history.catalog.phase !== "ready" || !end) return null;
    return focusWindowRuns(history.catalog.runs, end);
  }, [end, history.catalog, history.source]);
  const ids = useMemo(
    () => (runs ? [...runs.current, ...runs.previous].map((run) => run.audit_run_id) : null),
    [runs],
  );
  const battery = useBatteryRuns(ids, published);
  const split = useMemo(() => {
    if (!runs || !battery?.snapshots) return null;
    const byId = new Map(battery.snapshots.map((snapshot) => [snapshot.run.audit_run_id, snapshot]));
    const pick = (list: typeof runs.current) => list.flatMap((run) => byId.get(run.audit_run_id) ?? []);
    return { current: pick(runs.current), previous: pick(runs.previous) };
  }, [battery, runs]);

  const catalog = useApiRunCatalog();
  const apiRuns = useMemo(
    () => (catalog.phase === "ready" && split ? focusWindowApiRuns(catalog.runs, split, end) : { current: [], previous: [] }),
    [catalog, end, split],
  );
  const currentApi = useApiSnapshots(apiRuns.current);
  const previousApi = useApiSnapshots(apiRuns.previous);
  const pending = catalogLoadState(catalog);
  // The map builds its plan above the AI provider, where the tab read never arrives: it reads the
  // date-pill window the Summary reads instead, so its plan settles and matches Action Items.
  const provided = useHasAiSearchProvider();
  const { read: engineRead } = useEngineGroupRead();
  const summaryRead = useSummaryAiRead();
  const tabRead = provided ? engineRead : summaryRead;

  const pooled = useMemo<FocusWindowsRead>(() => {
    if (history.source === "fixture") {
      if (!published) return { phase: "loading" };
      const empty = { engines: [], questions: [], runs: [] };
      return { phase: "ready", windows: { current: published, previous: null }, summary: { current: empty, previous: empty } };
    }
    if (history.catalog.phase === "error") return { phase: "error", message: history.catalog.message };
    // X-35: no published run means no windows to pool; settled, not loading.
    if (noRun) {
      const empty = { engines: [], questions: [], runs: [] };
      return { phase: "ready", windows: { current: null, previous: null }, summary: { current: empty, previous: empty } };
    }
    if (!split || !battery) return { phase: "loading" };
    if (battery.error) return { phase: "error", message: battery.error };
    return focusWindowsReady(split, pending, currentApi, previousApi);
  }, [battery, currentApi, history.catalog, history.source, noRun, pending, previousApi, published, split]);

  return useMemo<FocusWindowsRead>(() => {
    if (pooled.phase !== "ready" || history.source === "fixture") return pooled;
    if (tabRead.phase !== "ready") return tabRead.phase === "loading" ? { phase: "loading" } : pooled;
    return { ...pooled, windows: { ...pooled.windows, current: tabRead.snapshot } };
  }, [history.source, pooled, tabRead]);
}
