import { preloadAnswerReadings } from "@/lib/ai-search/answer-readings";
import { engineErrorFirstPage, loadEngineErrorMarks } from "@/lib/ai-search/engine-errors";
import type { HistoryRunSummary } from "@/lib/ai-search/history-eligibility";
import { loadHistorySnapshot, type HistorySnapshotResult } from "@/lib/ai-search/history-queries";
import { historyReadLimit } from "@/lib/ai-search/read-limit";
import type { ReadingSpan } from "@/lib/ai-search/readings-window";
import { afterSiteTypes } from "@/lib/ai-search/site-types";
import { activeClientKey } from "@/lib/client/active-client";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";

/**
 * One store of loaded history runs for the page: the date pill's window, the Roadmap and Action Items
 * windows, and the source runs all read a run through it, so each run is read from the database once.
 * (Before, the date pill and the Roadmap windows each read the same last-30-days runs.)
 *
 * Runs are held without answer text, as every window reads them. A run that failed to read is
 * forgotten, so the next ask tries again; a run outside the review history stays answered.
 */
export type RunStore = {
  /** `later` queues the read behind reads asked directly: the previous 30 days wait for the open window. */
  read: (runId: string, options?: { later?: boolean }) => Promise<HistorySnapshotResult>;
  /** True when the run is loaded or on its way, so asking for it starts no read. */
  has: (runId: string) => boolean;
};

export type StoredRunRead = (runId: string, later: boolean) => Promise<HistorySnapshotResult>;

export function createRunStore(read: StoredRunRead): RunStore {
  const reads = new Map<string, Promise<HistorySnapshotResult>>();
  return {
    read(runId, options = {}) {
      const known = reads.get(runId);
      if (known) return known;
      const pending = read(runId, options.later === true)
        .catch((error): HistorySnapshotResult => ({ phase: "error", message: error instanceof Error ? error.message : String(error) }))
        .then((result) => {
          if (result.phase === "error") reads.delete(runId);
          return result;
        });
      reads.set(runId, pending);
      return pending;
    },
    has: (runId) => reads.has(runId),
  };
}

function readFromDatabase(runId: string, later: boolean): Promise<HistorySnapshotResult> {
  return afterSiteTypes(getCanvasSupabase(), () =>
    // No answer text: a window holds thousands of calls, and an evidence drawer reads its answer on demand.
    loadHistorySnapshot(getCanvasSupabase() as never, runId, { withAnswers: false, limit: later ? historyReadLimit.later : historyReadLimit }),
  );
}

/** One store per client shown. A page shows one client, so this holds one entry; a server holds none. */
const stores = new Map<string, RunStore>();

/** A history run for a window, read once per page load in the browser. */
function pageStore(): RunStore | null {
  if (typeof window === "undefined") return null;
  const clientKey = activeClientKey();
  let store = stores.get(clientKey);
  if (!store) {
    store = createRunStore(readFromDatabase);
    stores.set(clientKey, store);
  }
  return store;
}

export function readStoredRun(runId: string, options: { later?: boolean } = {}): Promise<HistorySnapshotResult> {
  return pageStore()?.read(runId, options) ?? readFromDatabase(runId, options.later === true);
}

type RunTimes = Pick<HistoryRunSummary, "started_at" | "completed_at" | "published_at">;

const DAY_MS = 86_400_000;

function dayStart(day: string | null | undefined): number {
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00.000Z`) : NaN;
}

/**
 * The time span one readings read should cover for a window: from a day before its first run started
 * to a day after its last run finished, widened to the window's own days so the API runs dated in it
 * are covered too. Only a guess at what to read at once: each run still takes exactly the readings
 * of its own calls' span, and a run the guess misses reads its own.
 */
export function windowReadingSpan(
  runs: readonly RunTimes[],
  bounds: { from: string | null; to: string | null } | null = null,
): ReadingSpan | null {
  let from = Infinity;
  let to = -Infinity;
  for (const run of runs) {
    for (const stamp of [run.started_at, run.completed_at, run.published_at]) {
      const at = stamp ? Date.parse(stamp) : NaN;
      if (Number.isNaN(at)) continue;
      from = Math.min(from, at);
      to = Math.max(to, at);
    }
  }
  const first = dayStart(bounds?.from);
  const last = dayStart(bounds?.to);
  if (!Number.isNaN(first)) from = Math.min(from, first);
  if (!Number.isNaN(last)) to = Math.max(to, last + DAY_MS);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return { from: new Date(from - DAY_MS).toISOString(), to: new Date(to + DAY_MS).toISOString() };
}

/**
 * Runs `start` once the first page of the engine-error list is back. The readings read is a dozen
 * pages at once; run alongside the list read it slowed that read to within reach of the database's
 * statement time limit. No run needs its readings before the whole list is in, so nothing waits longer.
 */
export function holdForEngineErrors(start: () => void, client: unknown = getCanvasSupabase()): void {
  // Makes sure the list read is under way (it is shared), so there is a first page to wait for.
  loadEngineErrorMarks(client, historyReadLimit.ahead).catch(() => {});
  void engineErrorFirstPage(client).then(start);
}

/**
 * Starts a window's reads: one readings read for its span, then each run through the store.
 * A window whose runs are all loaded or on their way starts nothing. Returns the runs' results in
 * the order given.
 */
export function readWindowRuns(
  runs: readonly HistoryRunSummary[],
  options: { later?: boolean; bounds?: { from: string | null; to: string | null } | null } = {},
): Promise<HistorySnapshotResult[]> {
  const store = pageStore();
  if (store && runs.some((run) => !store.has(run.audit_run_id))) {
    holdForEngineErrors(() => preloadAnswerReadings(windowReadingSpan(runs, options.bounds ?? null)));
  }
  return Promise.all(runs.map((run) => readStoredRun(run.audit_run_id, { later: options.later })));
}
