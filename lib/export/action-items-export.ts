import { loadCanvas } from "@/lib/canvasData";
import {
  apiEngineViewsEnabled,
  apiRunsInScope,
  loadApiRunCatalog,
  loadApiRunSnapshot,
  pairedApiRuns,
  type ApiCatalogResult,
  type ApiRunSummary,
  type ApiSnapshotResult,
} from "@/lib/ai-search/api-runs";
import { engineGroupRead, type ApiEngineLoad } from "@/lib/ai-search/engine-group-read";
import { compareRuns, utcDay, type HistoryRunSummary } from "@/lib/ai-search/history-eligibility";
import type { HistoryMode } from "@/lib/ai-search/history-mode";
import {
  loadHistoryCatalog,
  loadHistorySnapshot,
  type HistoryReadClient,
  type HistoryReadOptions,
  type HistorySnapshotResult,
} from "@/lib/ai-search/history-queries";
import { loadAiSearchRead, loadPublishedRunRow, type AiReadClient } from "@/lib/ai-search/queries";
import { createReadLimit } from "@/lib/ai-search/read-limit";
import { ensureSiteTypes } from "@/lib/ai-search/site-types";
import { windowQuestionSetChange } from "@/lib/ai-search/history-trends";
import { parseAiSelectionScope, runsInSelection, type AiSelectionScope } from "@/lib/ai-search/selection";
import { loadAiSelection } from "@/lib/ai-search/selection-load";
import { aiSearchStale, aiWindowPartial, questionSetMixed, selectionEndsOnPublishedRun } from "@/lib/ai-search/stale";
import type { AiCurrentRun, AiSearchRead, AiSearchSnapshot } from "@/lib/ai-search/types";
import { activeClient, activeClientKey } from "@/lib/client/active-client";
import { loadDashboardAsOf } from "@/lib/export/as-of";
import { loadExceptions } from "@/lib/export/map-export";
import { createRunCache, runCacheScope, type RunCache } from "@/lib/export/run-cache";
import type { ExportSource, SourceRead } from "@/lib/export/types";
import { formatInt } from "@/lib/fender-canvas/format";
import { withMapApprovedExceptions } from "@/lib/fender-canvas/map-approved-exceptions";
import type { StockLossRead } from "@/lib/fender-canvas/minimal-metric-kit";
import type { RetailCanvasRead } from "@/lib/fender-canvas/portfolio-retail-display";
import { loadPortfolioRetailSnapshot } from "@/lib/fender-canvas/portfolio-retail-queries";
import { staffFocus, type PlanFocus } from "@/lib/fender-canvas/roadmap-focus";
import {
  assembleRoadmapPlan,
  FIX_LIST_HEADER,
  fixListCells,
  focusWindowApiRuns,
  focusWindowsReady,
  priorRunIds,
  sourceRunsRead,
  type FocusWindowsRead,
  type RoadmapPlanInput,
  type RoadmapPlanRead,
} from "@/lib/fender-canvas/roadmap-plan-read";
import { focusWindowRuns, previousWindowEnd } from "@/lib/fender-canvas/roadmap-window";
import { loadStockLossRows } from "@/lib/fender-canvas/stock-loss";
import { readSavedPriorities } from "@/lib/priorities/saved-read";
import { priorityFocusKey, usableStoredPlan, type StoredPrioritiesRead } from "@/lib/priorities/store";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import type { FindabilityRead } from "@/lib/findability/copy";
import { loadFindabilityRead, type FindabilityClient } from "@/lib/findability/queries";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";
import { viewerAccessToken } from "@/lib/supabase/viewer-token";

export const ACTION_ITEMS_EXPORT_TABLE = "action-items-fixes";

/** The date-pill window every AI figure reads, with its stored battery runs and the pill's mode. */
export type ActionItemsWindow =
  | { phase: "ready"; read: AiSearchRead; battery: AiSearchSnapshot[]; mode: HistoryMode }
  | { phase: "error"; message: string };

/** The reads behind the fix list, each the read the browser makes. Tests pass fixtures. */
export type ActionItemsReads = {
  retail: () => Promise<RetailCanvasRead>;
  bundle: () => Promise<CanvasBundle | null>;
  findability: () => Promise<FindabilityRead>;
  stock: () => Promise<StockLossRead>;
  /** The published AI run (AiSearchContext). */
  published: () => Promise<AiSearchRead>;
  /** The date-pill window with its API runs and the engine switch (useMapAiSearch). */
  window: () => Promise<ActionItemsWindow>;
  /** The catalog of published runs (AiHistoryProvider). */
  historyCatalog: () => Promise<{ phase: "ready"; runs: HistoryRunSummary[] } | { phase: "error"; message: string }>;
  /** The API run catalog; "off" when the API-engine views are not read (useApiRunCatalog). */
  apiCatalog: () => Promise<ApiCatalogResult | { phase: "off" }>;
  /** One earlier published run (readPublishedRun). */
  run: (runId: string) => Promise<HistorySnapshotResult>;
  /** One API run (useApiSnapshots). */
  apiRun: (run: ApiRunSummary) => Promise<ApiSnapshotResult>;
};

const READY_NONE: ApiEngineLoad = { phase: "ready", snapshots: [] };

/** useApiSnapshots: no runs reads as none; a missing view or a failed read wins over the rest. */
async function apiSnapshots(reads: ActionItemsReads, runs: readonly ApiRunSummary[]): Promise<ApiEngineLoad> {
  if (runs.length === 0) return READY_NONE;
  const results = await Promise.all(runs.map((run) => reads.apiRun(run)));
  if (results.some((result) => result.phase === "missing")) return { phase: "missing" };
  const failed = results.find((result) => result.phase === "error");
  if (failed && failed.phase === "error") return { phase: "error", message: failed.message };
  return { phase: "ready", snapshots: results.flatMap((result) => (result.phase === "ready" ? [result.snapshot] : [])) };
}

/** catalogLoadState, for the catalog as read. */
function catalogPending(catalog: ApiCatalogResult | { phase: "off" }): ApiEngineLoad | null {
  if (catalog.phase === "off" || catalog.phase === "missing") return { phase: "missing" };
  if (catalog.phase === "error") return { phase: "error", message: catalog.message };
  return null;
}

function snapshotRead(result: HistorySnapshotResult): AiSearchRead {
  return result.phase === "ready" ? { phase: "ready", snapshot: result.snapshot } : { phase: "error", message: result.message };
}

/**
 * The plan the Action Items tab shows, built with the reads and functions the browser hooks use:
 * useSummaryAiRead (the date-pill window with its API runs and the engine switch), useSourceRuns
 * (the newest run in the window and the two runs before it, each with its API run), and
 * useFocusWindows (both 30-day windows with their API runs).
 */
export async function loadActionItemsPlan(
  input: ActionItemsReads,
  focus: PlanFocus = staffFocus(),
): Promise<RoadmapPlanRead> {
  return assembleRoadmapPlan(await loadActionItemsInputs(input, focus));
}

/**
 * Every input the plan is assembled from, read as loadActionItemsPlan reads them. The saved
 * Priorities list (lib/priorities/refresh.ts) keeps the slow AI parts of this and rebuilds the
 * list hourly from them with fresh retail, stock and catalog reads.
 */
export async function loadActionItemsInputs(
  input: ActionItemsReads,
  focus: PlanFocus = staffFocus(),
): Promise<RoadmapPlanInput> {
  const reads = onceEach(input);
  // The date-pill window is the slowest read and only the source runs wait for it.
  const windowRead = reads.window();
  const [retail, bundle, findability, stock, published, history, apiCatalog] = await Promise.all([
    reads.retail(),
    reads.bundle(),
    reads.findability(),
    reads.stock(),
    reads.published(),
    reads.historyCatalog(),
    reads.apiCatalog(),
  ]);
  const pending = catalogPending(apiCatalog);
  const current = published.phase === "ready" ? published.snapshot : null;
  // The focus windows need only the catalog and the published run, so they read beside the window.
  const windowsRead = focusWindows(reads, history, current, apiCatalog, pending);

  const mapRead = async (read: AiSearchRead): Promise<AiSearchRead> => {
    const snapshot = read.phase === "ready" ? read.snapshot : null;
    const paired = apiCatalog.phase === "ready" ? pairedApiRuns(apiCatalog.runs, snapshot) : [];
    return engineGroupRead(read, pending ?? (await apiSnapshots(reads, paired)), "all");
  };

  const sourceRuns = async (win: ActionItemsWindow, ai: AiSearchRead) => {
    // useSourceRuns: the newest run in the window, then the runs before it.
    const newestSnapshot =
      win.phase === "ready" ? ([...win.battery].sort((a, b) => compareRuns(a.run as never, b.run as never)).at(-1) ?? null) : null;
    const newest = newestSnapshot ? await mapRead({ phase: "ready", snapshot: newestSnapshot }) : ai;
    const ids =
      newest.phase === "ready" && history.phase === "ready" ? priorRunIds(history.runs, newest.snapshot.run.audit_run_id) : null;
    const prior = await Promise.all((ids ?? []).map(async (id) => mapRead(snapshotRead(await reads.run(id)))));
    return sourceRunsRead({ current: newest, ids, live: true, catalogFailed: history.phase === "error", prior });
  };

  const win = await windowRead;
  const ai: AiSearchRead = win.phase === "ready" ? win.read : { phase: "error", message: win.message };
  const aiStale = ai.phase === "ready" && win.phase === "ready" ? windowPartial(win, current) : null;
  const [sources, windows] = await Promise.all([sourceRuns(win, ai), windowsRead]);
  return { retail, bundle, findability, ai, aiStale, stock, sources, windows, focus };
}

/**
 * The reads with each earlier run and each API run read once: the source runs and the focus
 * windows name some of the same runs (the browser shares them through readPublishedRun).
 */
function onceEach(reads: ActionItemsReads): ActionItemsReads {
  const runs = new Map<string, Promise<HistorySnapshotResult>>();
  const apiRuns = new Map<string, Promise<ApiSnapshotResult>>();
  const once = <K, V>(cache: Map<K, Promise<V>>, key: K, read: () => Promise<V>): Promise<V> => {
    const cached = cache.get(key);
    if (cached) return cached;
    const next = read();
    cache.set(key, next);
    return next;
  };
  return {
    ...reads,
    run: (runId) => once(runs, runId, () => reads.run(runId)),
    apiRun: (run) => once(apiRuns, run.audit_run_id, () => reads.apiRun(run)),
  };
}

/** useAiStale: stale when the window ends on a stale published run; mixed across a question-set change. */
function windowPartial(win: Extract<ActionItemsWindow, { phase: "ready" }>, published: AiSearchSnapshot | null) {
  const run = published?.run ?? null;
  const day = run ? utcDay(run.published_at ?? run.completed_at) : null;
  const stale = run && selectionEndsOnPublishedRun(win.mode, run.audit_run_id, day) ? aiSearchStale(run) : null;
  const windowed = win.mode.kind !== "run" && win.mode.kind !== "legacy";
  return aiWindowPartial(stale, questionSetMixed(windowed ? windowQuestionSetChange(win.battery) : null));
}

/** The pill's default when a download names no selection: the last 30 days, every engine. */
const DEFAULT_SCOPE: AiSelectionScope = { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: true };

/** useFocusWindows: the 30 days ending on the published run and the 30 days before. */
async function focusWindows(
  reads: ActionItemsReads,
  history: Awaited<ReturnType<ActionItemsReads["historyCatalog"]>>,
  published: AiSearchSnapshot | null,
  apiCatalog: ApiCatalogResult | { phase: "off" },
  pending: ApiEngineLoad | null,
): Promise<FocusWindowsRead> {
  if (history.phase === "error") return { phase: "error", message: history.message };
  const end = published ? utcDay(published.run.published_at ?? published.run.completed_at) : null;
  if (!end) return { phase: "loading" };
  const runs = focusWindowRuns(history.runs, end);
  const results = await Promise.all(
    [...runs.current, ...runs.previous].map((run) =>
      published && run.audit_run_id === published.run.audit_run_id
        ? Promise.resolve<HistorySnapshotResult>({ phase: "ready", snapshot: published })
        : reads.run(run.audit_run_id),
    ),
  );
  const failed = results.find((result) => result.phase !== "ready");
  if (failed && "message" in failed) return { phase: "error", message: failed.message };
  const byId = new Map(
    results.flatMap((result) => (result.phase === "ready" ? [[result.snapshot.run.audit_run_id, result.snapshot] as const] : [])),
  );
  const pick = (list: readonly HistoryRunSummary[]) => list.flatMap((run) => byId.get(run.audit_run_id) ?? []);
  const split = { current: pick(runs.current), previous: pick(runs.previous) };
  const apiRuns = apiCatalog.phase === "ready" ? focusWindowApiRuns(apiCatalog.runs, split, end) : { current: [], previous: [] };
  const [currentApi, previousApi] = await Promise.all([apiSnapshots(reads, apiRuns.current), apiSnapshots(reads, apiRuns.previous)]);
  return focusWindowsReady(split, pending, currentApi, previousApi);
}

/**
 * No fix-list cell reads an answer's text (the drawers fetch it one answer at a time), so the
 * runs are read without it, as the date-pill window is: one request per run through the
 * run-rows function instead of page after page of answer text.
 */
export const RUN_READ: HistoryReadOptions = { withAnswers: false };

/**
 * Reads at once per download queue. The browser keeps four because the signed-out role stops a
 * statement at 3 s; the export always reads signed in (8 s), and eight at once measured faster.
 */
export const SERVER_READ_CONCURRENCY = 8;

/**
 * The earlier runs the plan will ask for, named from the published run's row before the full
 * published read lands: the date-pill window's runs and both 30-day focus windows. The published
 * run itself is left out (the focus windows reuse the published read for it). Only a guess to
 * start reads early: the plan still names its own runs, and any it names that are not here are
 * read then.
 */
export function runsToPrefetch(
  catalog: readonly HistoryRunSummary[],
  published: Pick<AiCurrentRun, "audit_run_id" | "published_at" | "completed_at">,
  scope: AiSelectionScope,
): string[] {
  const end = utcDay(published.published_at ?? published.completed_at);
  if (!end) return [];
  const focus = focusWindowRuns(catalog, end);
  const window =
    scope.mode.kind === "run" ? [{ audit_run_id: scope.mode.runId }] : runsInSelection(catalog, scope.mode, scope.windowEnd ?? end);
  const ids = [...new Set([...window, ...focus.current, ...focus.previous].map((run) => run.audit_run_id))].filter(
    (id) => id !== published.audit_run_id,
  );
  // The first run read also learns whether the run-rows function answers, and the rest wait for
  // that answer; the run with the fewest calls goes first so the wait is short.
  const calls = new Map(catalog.map((run) => [run.audit_run_id, run.expected_calls ?? Number.POSITIVE_INFINITY]));
  const size = (id: string) => calls.get(id) ?? Number.POSITIVE_INFINITY;
  const first = ids.reduce<string | null>((best, id) => (best === null || size(id) < size(best) ? id : best), null);
  return first === null ? [] : [first, ...ids.filter((id) => id !== first)];
}

/**
 * The API runs dated in the window and both focus windows, named from the published run's row.
 * A superset of what the plan reads (it also keeps only the runs that asked the battery's
 * questions); the API runs are small, so reading a few extra beside the battery runs is cheaper
 * than waiting for the battery runs to name them.
 */
export function apiRunsToPrefetch(
  catalog: readonly ApiRunSummary[],
  published: Pick<AiCurrentRun, "published_at" | "completed_at">,
  scope: AiSelectionScope,
): ApiRunSummary[] {
  const end = utcDay(published.published_at ?? published.completed_at);
  if (!end) return [];
  const window = scope.mode.kind === "run" ? [] : apiRunsInScope(catalog, scope.mode, scope.windowEnd ?? end);
  const focus = [
    ...apiRunsInScope(catalog, { kind: "month" }, end),
    ...apiRunsInScope(catalog, { kind: "month" }, previousWindowEnd(end)),
  ];
  return [...new Map([...window, ...focus].map((run) => [run.audit_run_id, run])).values()];
}

/**
 * Stored runs kept for the same login's next download (lib/export/run-cache.ts). One download
 * reads about seventeen battery runs and a dozen API runs; the limits keep one download's worth.
 */
const RUN_CACHE_TTL_MS = 10 * 60 * 1000;
const RUN_CACHE = createRunCache({ ttlMs: RUN_CACHE_TTL_MS, max: 24 });
const API_RUN_CACHE = createRunCache({ ttlMs: RUN_CACHE_TTL_MS, max: 32 });

/** An API run read is cached with the catalog's counts, so a run that grew is read again. */
export function apiRunCacheKey(run: ApiRunSummary): string {
  return [run.audit_run_id, run.run_state, run.attempted_calls, run.answered_calls, run.completed_at].join(":");
}

/** One promise per key: the second ask for the same read waits for the first. */
function memo<K, V>(read: (key: K) => Promise<V>, keyOf: (key: K) => string = String): (key: K) => Promise<V> {
  const cache = new Map<string, Promise<V>>();
  return (key) => {
    const id = keyOf(key);
    const cached = cache.get(id);
    if (cached) return cached;
    const next = read(key);
    cache.set(id, next);
    return next;
  };
}

/**
 * The reads against the live database, as the dashboard makes them, for the pill's selection.
 * The date-pill window reads the published run, the catalogs, and its runs through the same
 * reads as the rest of the plan, so a run in both the window and a focus window is read once.
 */
export function liveActionItemsReads(scope: AiSelectionScope = DEFAULT_SCOPE): ActionItemsReads {
  const client = getCanvasSupabase();
  const history = client as unknown as HistoryReadClient;
  // Site types load once per client before any run is read (afterSiteTypes in the browser).
  const siteTypes = ensureSiteTypes(client);
  const published = memo(() =>
    siteTypes
      .then(() => loadAiSearchRead(client as unknown as AiReadClient))
      .catch((error: unknown): AiSearchRead => ({ phase: "error", message: error instanceof Error ? error.message : String(error) })),
  );
  const historyCatalog = memo(() => loadHistoryCatalog(history));
  const apiCatalog = memo(() => loadApiRunCatalog(history));
  // One download's own queues, wider than the browser's: a signed-in read may run 8 s.
  const runLimit = createReadLimit(SERVER_READ_CONCURRENCY);
  const apiLimit = createReadLimit(SERVER_READ_CONCURRENCY);
  // The same login's earlier download on this server instance may hold these runs already.
  const cacheScope = viewerAccessToken().then((token) => runCacheScope(activeClientKey(), token));
  const cached = async <V extends { phase: string }>(cache: RunCache, key: string, load: () => Promise<V>): Promise<V> => {
    const scope = await cacheScope;
    return scope ? cache.read(`${scope}:${key}`, load) : load();
  };
  const run = memo(
    ({ runId, options }: { runId: string; options: HistoryReadOptions }) =>
      cached(RUN_CACHE, `${runId}:${options.withCitations !== false}`, () =>
        siteTypes.then(() => loadHistorySnapshot(history, runId, { ...RUN_READ, limit: runLimit, ...options })),
      ),
    ({ runId, options }) => `${runId}:${options.withCitations !== false}`,
  );
  const apiRun = memo(
    (summary: ApiRunSummary) =>
      cached(API_RUN_CACHE, apiRunCacheKey(summary), () => loadApiRunSnapshot(history, summary, { ...RUN_READ, limit: apiLimit })),
    (summary) => summary.audit_run_id,
  );
  // The full published read takes seconds (its citations page one after another), and both the
  // window and the focus windows wait for it before naming their runs. Its row alone names the
  // same day, so the runs start loading from it; the plan then finds them already read.
  const publishedRow = loadPublishedRunRow(client as unknown as AiReadClient);
  void Promise.all([publishedRow, historyCatalog(undefined)])
    .then(([row, catalog]) => {
      if (!row || catalog.phase !== "ready") return;
      for (const runId of runsToPrefetch(catalog.runs, row, scope)) void run({ runId, options: {} });
    })
    .catch(() => {});
  if (apiEngineViewsEnabled()) {
    void Promise.all([publishedRow, apiCatalog(undefined)])
      .then(([row, catalog]) => {
        if (!row || catalog.phase !== "ready") return;
        for (const summary of apiRunsToPrefetch(catalog.runs, row, scope)) void apiRun(summary);
      })
      .catch(() => {});
  }
  return {
    retail: async () => {
      try {
        const [snapshot, exceptions] = await Promise.all([loadPortfolioRetailSnapshot(), loadExceptions()]);
        return { phase: "ready", snapshot: withMapApprovedExceptions(snapshot, exceptions.asins, { failed: exceptions.failed }) };
      } catch {
        return { phase: "error" };
      }
    },
    bundle: () => loadCanvas().catch(() => null),
    findability: () =>
      loadFindabilityRead(client as unknown as FindabilityClient).catch(
        (error: unknown): FindabilityRead => ({ phase: "error", message: error instanceof Error ? error.message : String(error) }),
      ),
    stock: async () => {
      try {
        const next = await loadStockLossRows();
        return next.available ? { phase: "ready", rows: next.rows, populationCount: next.populationCount } : { phase: "error" };
      } catch {
        return { phase: "error" };
      }
    },
    published: () => published(undefined),
    window: async () => {
      try {
        await siteTypes;
        const loaded = await loadAiSelection(
          client as never,
          scope,
          { citations: true },
          {
            published: () => published(undefined),
            catalog: () => historyCatalog(undefined),
            run: (runId, options) => run({ runId, options }),
            apiCatalog: () => apiCatalog(undefined),
            apiRun,
          },
        );
        if (!loaded.ok) return { phase: "error", message: loaded.message };
        return { phase: "ready", read: loaded.selection.read, battery: loaded.selection.battery, mode: scope.mode };
      } catch (error) {
        return { phase: "error", message: error instanceof Error ? error.message : String(error) };
      }
    },
    historyCatalog: () => historyCatalog(undefined),
    apiCatalog: async () => (apiEngineViewsEnabled() ? apiCatalog(undefined) : { phase: "off" }),
    run: (runId) => run({ runId, options: {} }),
    apiRun,
  };
}

function plural(count: number, one: string, many: string): string {
  return `${formatInt(count)} ${count === 1 ? one : many}`;
}

/** The fix list as a download: every row in Action Items order, cells as the screen reads them. */
export function actionItemsExportSource(read: Pick<RoadmapPlanRead, "plan">, today: Date, asOf: string, focus: PlanFocus): ExportSource {
  const findings = read.plan.filter((item) => item.kind === "finding").length;
  const actions = read.plan.length - findings;
  return {
    table: ACTION_ITEMS_EXPORT_TABLE,
    header: [...FIX_LIST_HEADER],
    rows: read.plan.map((item) => ({ key: item.id, cells: fixListCells(item, today) })),
    filter: focus.kind === "category" ? `Focus: ${focus.key}.` : null,
    sort: "Priority order.",
    population: `${plural(findings, "current finding", "current findings")}, then ${plural(actions, "action", "actions")}`,
    asOf,
  };
}

/** Download CSV for the Action Items fix list (X-10), on the date pill's selection when sent. */
export async function loadActionItemsSource(scope: Record<string, unknown> | null = null): Promise<SourceRead> {
  try {
    const focus = staffFocus(activeClient().roadmapFocusCategory);
    const selection = parseAiSelectionScope(scope?.ai) ?? DEFAULT_SCOPE;
    const asOf = loadDashboardAsOf();
    const read = await actionItemsPlanForDownload(selection, focus);
    return { ok: true, source: actionItemsExportSource(read, new Date(), (await asOf).asOf, focus) };
  } catch {
    return { ok: false, message: "The fix list could not be read. Try again." };
  }
}

/**
 * The saved Priorities list when it was built for this selection and the published run live now
 * (lib/priorities/store.ts); otherwise the live plan, as before. One small read decides.
 */
export async function actionItemsPlanForDownload(
  selection: AiSelectionScope,
  focus: PlanFocus,
  saved: () => Promise<StoredPrioritiesRead> = () => readSavedPriorities(),
  live: () => Promise<Pick<RoadmapPlanRead, "plan">> = () => loadActionItemsPlan(liveActionItemsReads(selection), focus),
): Promise<Pick<RoadmapPlanRead, "plan">> {
  const stored = usableStoredPlan(await saved(), {
    mode: selection.mode,
    windowEnd: selection.windowEnd,
    engines: selection.engines,
    source: "live",
    focusKey: priorityFocusKey(focus),
  });
  return stored ? stored.read : live();
}
