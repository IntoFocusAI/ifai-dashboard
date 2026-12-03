"use client";

import { useEffect, useMemo, useState } from "react";
import { useAiHistory } from "@/components/v3/live/ai-search/AiHistoryContext";
import { catalogLoadState, useApiRunCatalog, useApiSnapshots } from "@/components/v3/live/ai-search/useApiEngineLoad";
import { useFindability } from "@/components/v3/live/findability/FindabilityContext";
import { useStockLossRead } from "@/components/v3/live/useMinimalMetricReads";
import { useSummaryAiRead, useSummaryAiStale } from "@/components/v3/live/useSummaryAiRead";
import { useEngineGroupChoice } from "@/components/v3/live/ai-search/engine-group-store";
import { useSavedPriorities } from "@/components/v3/live/useSavedPriorities";
import { readPublishedRun, useFocusWindows } from "@/components/v3/live/useFocusWindows";
import { engineGroupRead } from "@/lib/ai-search/engine-group-read";
import { compareRuns, type HistoryRunSummary } from "@/lib/ai-search/history-eligibility";
import type { AiSearchRead } from "@/lib/ai-search/types";
import type { RetailCanvasRead } from "@/lib/fender-canvas/portfolio-retail-display";
import { staffFocus, type PlanFocus } from "@/lib/fender-canvas/roadmap-focus";
import {
  assembleRoadmapPlan,
  pairedApiRuns,
  priorRunIds,
  sourceRunsRead,
  type RoadmapPlanRead,
  type SourceRunsRead,
} from "@/lib/fender-canvas/roadmap-plan-read";
import { PLAN_PENDING, planSettled } from "@/lib/fender-canvas/plan-settled";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import type { FindabilityRead } from "@/lib/findability/copy";
import { chooseRoadmapPlan, priorityFocusKey, usableStoredPlan, type PlanOrigin } from "@/lib/priorities/store";

export type { RoadmapPlanRead, SourceRunsRead };

/**
 * The plan read, plus whether every read it ranks has settled. Until then the list is the saved
 * Priorities list when one fits the selection (origin "saved"), else PLAN_PENDING.
 */
export type SettledRoadmapPlan = RoadmapPlanRead & { settled: boolean; origin: PlanOrigin };

const LOADING: AiSearchRead = { phase: "loading" };

/** One published run with its matching API run, on All engines. */
function useRunWithApi(published: AiSearchRead): AiSearchRead {
  const catalog = useApiRunCatalog();
  const snapshot = published.phase === "ready" ? published.snapshot : null;
  const paired = useMemo(
    () => (catalog.phase === "ready" ? pairedApiRuns(catalog.runs, snapshot) : []),
    [catalog, snapshot],
  );
  const load = useApiSnapshots(paired);
  const pending = useMemo(() => catalogLoadState(catalog), [catalog]);
  return useMemo(() => engineGroupRead(published, pending ?? load, "all"), [published, pending, load]);
}

function usePriorRun(runId: string | null): AiSearchRead {
  const [state, setState] = useState<{ id: string | null; read: AiSearchRead }>({ id: null, read: LOADING });
  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    void readPublishedRun(runId).then((result) => {
      if (cancelled) return;
      setState({
        id: runId,
        read: result.phase === "ready" ? { phase: "ready", snapshot: result.snapshot } : { phase: "error", message: result.message },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [runId]);
  return runId && state.id === runId ? state.read : LOADING;
}

/**
 * The newest published run in the date-pill window: the run the pill picked, or the last run of
 * the window. Source actions count back from it, and Action Items names its counts.
 */
function useNewestWindowRun(): AiSearchRead {
  const history = useAiHistory();
  const { mode, selected, trend, current } = history;
  return useMemo<AiSearchRead>(() => {
    if (mode.kind === "legacy") return current;
    if (mode.kind === "run") {
      if (selected.phase === "ready") return { phase: "ready", snapshot: selected.snapshot };
      return selected.phase === "error" ? { phase: "error", message: selected.message } : selected.phase === "unavailable" ? current : LOADING;
    }
    if (mode.kind === "month" && current.phase !== "ready") return current;
    if (trend.phase === "unavailable") return current;
    if (trend.phase !== "ready") return trend.phase === "error" ? { phase: "error", message: trend.message } : LOADING;
    const newest = [...trend.snapshots].sort((a, b) => compareRuns(a.run as HistoryRunSummary, b.run as HistoryRunSummary)).at(-1);
    return newest ? { phase: "ready", snapshot: newest } : current;
  }, [current, mode, selected, trend]);
}

/** The last published runs, latest first, from the newest run in the window, each with its API run. */
function useSourceRuns(current: AiSearchRead): SourceRunsRead {
  const history = useAiHistory();
  const currentId = current.phase === "ready" ? current.snapshot.run.audit_run_id : null;
  const ids = useMemo(() => {
    if (!currentId || history.source !== "live" || history.catalog.phase !== "ready") return null;
    return priorRunIds(history.catalog.runs, currentId);
  }, [currentId, history.catalog, history.source]);
  const first = useRunWithApi(usePriorRun(ids?.[0] ?? null));
  const second = useRunWithApi(usePriorRun(ids?.[1] ?? null));

  return useMemo(
    () =>
      sourceRunsRead({
        current,
        ids,
        live: history.source === "live",
        catalogFailed: history.source === "live" && history.catalog.phase === "error",
        prior: (ids ?? []).map((_, index) => (index === 0 ? first : second)),
      }),
    [current, first, second, history.catalog.phase, history.source, ids],
  );
}

/**
 * The plan Action Items and the Roadmap show, on the date-pill window every AI figure reads
 * (Brian Magazu, 12 Nov 2026). It is rebuilt on every read, so actions whose trigger clears drop off and new ones enter. The focus
 * IntoFocus staff set per client (staffFocus) narrows the plan to one category; the default is
 * the whole brand. The server download builds the same plan with assembleRoadmapPlan.
 */
export function useRoadmapPlan(
  retail: RetailCanvasRead,
  bundle: CanvasBundle | null,
  focus: PlanFocus = staffFocus(),
  /** The map builds the plan above the findability provider, so it passes its read. */
  findabilityRead?: FindabilityRead,
): SettledRoadmapPlan {
  const ai = useSummaryAiRead();
  const aiStale = useSummaryAiStale(ai);
  const contextFindability = useFindability();
  const findability = findabilityRead ?? contextFindability;
  const stock = useStockLossRead();
  const sources = useSourceRuns(useRunWithApi(useNewestWindowRun()));
  const windows = useFocusWindows();
  const savedRead = useSavedPriorities();
  const { mode, source } = useAiHistory();
  const [engines] = useEngineGroupChoice();
  // The saved list only for the default selection; a moved date pill or engine switch reads live.
  const saved = useMemo(
    () => usableStoredPlan(savedRead, { mode, windowEnd: null, engines, source, focusKey: priorityFocusKey(focus) }),
    [engines, focus, mode, savedRead, source],
  );

  const live = useMemo(() => {
    // No ranking until every source it ranks has loaded: a partial ranking shows a different #1
    // for a few seconds, then settles. A failed read counts as settled and keeps its handling.
    if (!planSettled({ retail, bundle, findability, ai, stock, sources, windows })) {
      const read = assembleRoadmapPlan({ retail, bundle, findability, ai, aiStale, stock, sources, windows, focus });
      return { ...read, plan: PLAN_PENDING, sources: { phase: "loading" as const }, settled: false };
    }
    return { ...assembleRoadmapPlan({ retail, bundle, findability, ai, aiStale, stock, sources, windows, focus }), settled: true };
  }, [ai, aiStale, bundle, findability, focus, retail, sources, stock, windows]);
  // The saved list shows first; the live reads keep loading and replace it once they settle.
  return useMemo(() => chooseRoadmapPlan(live, saved), [live, saved]);
}
