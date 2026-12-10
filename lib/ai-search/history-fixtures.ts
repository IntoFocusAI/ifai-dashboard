import { runSummaryOf, utcDay, type HistoryRunSummary } from "@/lib/ai-search/history-eligibility";
import { storedRunSnapshot, storedRunSnapshots } from "@/lib/ai-search/stored-run-copy";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";

/**
 * `?ai-history=fixture` opens this copy of the stored runs.
 * The live AI Search tabs start on the last 30 days. The map stays on the published run.
 *
 * SERVER AND TESTS ONLY: this module holds the stored runs' rows. The browser asks the server for
 * them (lib/ai-search/useStoredRunCopy.ts), which sends them only to a viewer who may open their
 * client (X-16, 30 Nov 2026).
 */

export function historyFixtureSnapshots(): AiSearchSnapshot[] {
  return storedRunSnapshots();
}

export function historyFixtureSnapshot(runId: string): AiSearchSnapshot | null {
  return storedRunSnapshot(runId);
}

export function historyFixtureSummaries(): HistoryRunSummary[] {
  return historyFixtureSnapshots().map((snapshot) => runSummaryOf(snapshot.run));
}

export function fixtureDay(runId: string): string | null {
  const snapshot = historyFixtureSnapshot(runId);
  return snapshot ? utcDay(snapshot.run.published_at ?? snapshot.run.completed_at) : null;
}
