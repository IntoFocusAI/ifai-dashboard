import "server-only";
/**
 * Rebuilds the saved Priorities list for one client (DRAFT; table from
 * supabase/migrations/20261203230000_priorities_snapshots.sql, not applied yet).
 *
 * - "full" (after an AI run publishes): reads everything the Action Items CSV reads, builds the
 *   plan with the dashboard's own plan code, and saves the list with its AI inputs.
 * - "list" (hourly): reads retail, stock, catalog and findability fresh and rebuilds the list from
 *   the saved AI inputs. It becomes "full" when there are none, they were saved under another
 *   version or focus, or a newer run has been published since. A rebuild that changes no figure
 *   is not written.
 *
 * Run inside runWithClient and runWithViewerToken (the route does both): the reads are the
 * dashboard's own, as the viewer the route names. The write uses the service-role client.
 */
import { loadPublishedRunRow, type AiReadClient } from "@/lib/ai-search/queries";
import { activeClient } from "@/lib/client/active-client";
import { liveActionItemsReads, loadActionItemsInputs } from "@/lib/export/action-items-export";
import { assembleRoadmapPlan, type RoadmapPlanInput } from "@/lib/fender-canvas/roadmap-plan-read";
import { staffFocus } from "@/lib/fender-canvas/roadmap-focus";
import { aiInputsOf, packAiInputs, planSignature, unpackAiInputs, unsaveableReason } from "@/lib/priorities/ai-inputs";
import {
  isMissingTableError,
  parseStoredRow,
  priorityFocusKey,
  PRIORITIES_SCHEMA,
  PRIORITIES_STORE_VERSION,
  PRIORITIES_TABLE,
  storedPlanRead,
} from "@/lib/priorities/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";

export type RefreshMode = "full" | "list";

export type RefreshResult =
  | {
      ok: true;
      clientKey: string;
      requested: RefreshMode;
      ran: RefreshMode;
      /** False when an hourly rebuild changed no figure, so nothing was written. */
      written: boolean;
      items: number;
      sourceRunId: string | null;
      ms: number;
      /** Size of the saved AI inputs, gzipped base64 (full only). */
      aiInputsBytes: number | null;
      note: string | null;
    }
  | { ok: false; clientKey: string; requested: RefreshMode; message: string; ms: number };

const ROW_COLUMNS = "client_key, store_version, focus_key, plan, source_run_id, built_at, ai_built_at, ai_inputs_gzip";

export async function refreshPriorities(clientKey: string, requested: RefreshMode): Promise<RefreshResult> {
  const started = Date.now();
  const failed = (message: string): RefreshResult => ({ ok: false, clientKey, requested, message, ms: Date.now() - started });
  const focus = staffFocus(activeClient().roadmapFocusCategory);
  const focusKey = priorityFocusKey(focus);
  const admin = createAdminClient();
  const table = () => admin.schema(PRIORITIES_SCHEMA).from(PRIORITIES_TABLE);

  const [existing, published] = await Promise.all([
    table().select(ROW_COLUMNS).eq("client_key", clientKey).maybeSingle(),
    loadPublishedRunRow(getCanvasSupabase() as unknown as AiReadClient),
  ]);
  if (existing.error) {
    return failed(
      isMissingTableError(existing.error)
        ? "command.priorities_snapshots does not exist yet: apply supabase/migrations/20261203230000_priorities_snapshots.sql."
        : existing.error.message,
    );
  }
  const row = existing.data as Record<string, unknown> | null;
  const stored = row ? parseStoredRow(row) : null;
  const sourceRunId = published?.audit_run_id ?? null;
  const reads = liveActionItemsReads();

  let ran: RefreshMode = "full";
  let note: string | null = null;
  let input: RoadmapPlanInput | null = null;
  if (requested === "list") {
    const saved = unpackAiInputs(typeof row?.ai_inputs_gzip === "string" ? row.ai_inputs_gzip : null);
    if (!saved || !stored) note = "no saved AI inputs; ran full";
    else if (stored.focusKey !== focusKey) note = "staff focus changed; ran full";
    else if (sourceRunId && stored.sourceRunId !== sourceRunId) note = "a newer run is published; ran full";
    else {
      const [retail, bundle, findability, stock] = await Promise.all([reads.retail(), reads.bundle(), reads.findability(), reads.stock()]);
      input = { retail, bundle, findability, stock, ...saved, focus };
      ran = "list";
    }
  }
  if (!input) input = await loadActionItemsInputs(reads, focus);

  const refusal = unsaveableReason(input);
  if (refusal) return failed(`Not saved (${refusal}). The screen keeps the last saved list or reads live.`);
  const read = assembleRoadmapPlan(input);

  if (ran === "list" && stored && planSignature(read) === planSignature(stored.read)) {
    return { ok: true, clientKey, requested, ran, written: false, items: read.plan.length, sourceRunId, ms: Date.now() - started, aiInputsBytes: null, note };
  }

  const now = new Date().toISOString();
  const packed = ran === "full" ? packAiInputs(aiInputsOf(input)) : null;
  const write = {
    client_key: clientKey,
    store_version: PRIORITIES_STORE_VERSION,
    focus_key: focusKey,
    plan: storedPlanRead(read),
    source_run_id: ran === "full" ? sourceRunId : (stored?.sourceRunId ?? sourceRunId),
    built_at: now,
    build_ms: Date.now() - started,
    ...(packed ? { ai_inputs_gzip: packed, ai_built_at: now } : {}),
  };
  const saved = await table().upsert(write, { onConflict: "client_key" });
  if (saved.error) return failed(saved.error.message);
  return {
    ok: true,
    clientKey,
    requested,
    ran,
    written: true,
    items: read.plan.length,
    sourceRunId: write.source_run_id,
    ms: Date.now() - started,
    aiInputsBytes: packed ? packed.length : null,
    note,
  };
}
