/**
 * The slow AI inputs of the Priorities list, saved beside it (ai_inputs_gzip): the date-pill
 * window read (the current run summary with its API runs), its asterisk reading, the newest run
 * in the window with the two earlier runs the source actions read, and both 30-day windows with
 * their summaries. Gzipped JSON in base64: the run reads repeat the same keys and domains, so this
 * is a small fraction of the raw JSON.
 *
 * The hourly list rebuild assembles the plan from these with fresh retail, stock, catalog and
 * findability reads, through the same assembleRoadmapPlan the screen uses, so the order matches.
 * Server only (node:zlib).
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { pendingPlanReads } from "@/lib/fender-canvas/plan-settled";
import type { RoadmapPlanInput, RoadmapPlanRead } from "@/lib/fender-canvas/roadmap-plan-read";
import { PRIORITIES_STORE_VERSION } from "@/lib/priorities/store";

export type SavedAiInputs = Pick<RoadmapPlanInput, "ai" | "aiStale" | "sources" | "windows">;

type Packed = { version: number; inputs: SavedAiInputs };

export function aiInputsOf(input: RoadmapPlanInput): SavedAiInputs {
  return { ai: input.ai, aiStale: input.aiStale, sources: input.sources, windows: input.windows };
}

export function packAiInputs(inputs: SavedAiInputs): string {
  const packed: Packed = { version: PRIORITIES_STORE_VERSION, inputs };
  return gzipSync(Buffer.from(JSON.stringify(packed), "utf8")).toString("base64");
}

/** Null when the text is not a packed read of this version. */
export function unpackAiInputs(text: string | null | undefined): SavedAiInputs | null {
  if (!text) return null;
  try {
    const packed = JSON.parse(gunzipSync(Buffer.from(text, "base64")).toString("utf8")) as Partial<Packed>;
    if (packed.version !== PRIORITIES_STORE_VERSION || !packed.inputs) return null;
    const { ai, sources, windows } = packed.inputs;
    if (!ai?.phase || !sources?.phase || !windows?.phase) return null;
    return { ai, aiStale: packed.inputs.aiStale ?? null, sources, windows };
  } catch {
    return null;
  }
}

/**
 * Why a set of inputs may not be saved, or null when it may. A list is saved only when every read
 * it ranks has settled (on the server every read has returned, so a read still "loading" here,
 * such as canvas metrics read as null, failed) and the AI window read: a list built on a failed AI read would show for
 * up to an hour, where the live page would only show it until the next read.
 */
export function unsaveableReason(input: RoadmapPlanInput): string | null {
  const pending = pendingPlanReads(input);
  if (pending.length) return `not ready: ${pending.join(", ")}`;
  if (input.ai.phase !== "ready") return `AI window read ${input.ai.phase}`;
  return null;
}

/** The figures a viewer sees, in order: an hourly rebuild that changes none of them is not written. */
export function planSignature(read: Pick<RoadmapPlanRead, "plan">): string {
  return read.plan.map((item) => [item.id, item.rank, item.phase, item.percent, item.ratio, item.statusLabel].join("|")).join("\n");
}
