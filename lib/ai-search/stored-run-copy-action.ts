"use server";

import { historyFixtureSnapshots } from "@/lib/ai-search/history-fixtures";
import { STORED_RUN_COPY_CLIENT } from "@/lib/ai-search/review-runs";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";
import { viewerClientSettings } from "@/lib/client/viewer-clients";

/**
 * The bundled copy of the stored review runs (`?ai-history=fixture`, and the battery gaps of those
 * runs), read on the server. Only a viewer who may open the client the runs belong to gets them;
 * anyone else gets null. The copy is no longer in the browser build (X-16, 30 Nov 2026).
 */
export async function loadStoredRunCopy(): Promise<AiSearchSnapshot[] | null> {
  const clients = await viewerClientSettings();
  if (!clients.some((c) => c.client_key === STORED_RUN_COPY_CLIENT)) return null;
  return historyFixtureSnapshots();
}
