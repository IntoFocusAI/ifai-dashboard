/**
 * The saved Priorities list for the client on screen, read as the signed-in viewer (row-level
 * security: staff, or that client's own logins). Browser and server: the server download runs it
 * inside runWithViewerToken. Off, missing or unusable reads fall back to the live plan.
 */
import { activeClientKey } from "@/lib/client/active-client";
import { loadPublishedRunRow, type AiReadClient } from "@/lib/ai-search/queries";
import { getCanvasSupabase, getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import { loadStoredPriorities, prioritiesStoreEnabled, type PrioritiesReadClient, type StoredPrioritiesRead } from "@/lib/priorities/store";

export function readSavedPriorities(clientKey: string = activeClientKey()): Promise<StoredPrioritiesRead> {
  if (!prioritiesStoreEnabled()) return Promise.resolve({ phase: "off" });
  return loadStoredPriorities(getPublicCanvasSupabase() as unknown as PrioritiesReadClient, clientKey, () =>
    loadPublishedRunRow(getCanvasSupabase() as unknown as AiReadClient),
  );
}
