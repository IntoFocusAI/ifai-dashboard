/**
 * The saved Priorities list (DRAFT, proposal of 3 Dec 2026; migration
 * supabase/migrations/20261203230000_priorities_snapshots.sql, not applied yet).
 *
 * One row per client in command.priorities_snapshots holds the ranked list the dashboard's own plan
 * code built on the server (lib/priorities/refresh.ts), with the published run it was built from.
 * The screen (useRoadmapPlan) and the Action Items CSV show it while their live reads load, and
 * only on the default selection: the last 30 days, every engine, the staff focus it was built for,
 * the same published run, and the same saved shape. Anything else reads live, as before.
 *
 * Off until NEXT_PUBLIC_PRIORITIES_STORE is "on". A missing table or a failed read falls back to
 * the live plan. Browser-safe and server-safe: the read takes its client as an argument.
 */
import { DEFAULT_ENGINE_GROUP_CHOICE, type EngineGroupChoice } from "@/lib/ai-search/engine-group";
import { utcDay } from "@/lib/ai-search/history-eligibility";
import type { HistoryMode } from "@/lib/ai-search/history-mode";
import type { AiCurrentRun } from "@/lib/ai-search/types";
import type { PlanFocus } from "@/lib/fender-canvas/roadmap-focus";
import type { RoadmapPlanRead } from "@/lib/fender-canvas/roadmap-plan-read";

/** Bump when PlanItem or the saved read changes shape: rows saved under another version read as none. */
export const PRIORITIES_STORE_VERSION = 1;

export const PRIORITIES_SCHEMA = "command";
export const PRIORITIES_TABLE = "priorities_snapshots";

/** The columns a signed-in viewer may read (the migration grants these, not ai_inputs_gzip). */
export const PRIORITIES_VIEWER_COLUMNS = "client_key, store_version, focus_key, plan, source_run_id, built_at, ai_built_at";

/** The parts of the plan read the surfaces show. The AI reads themselves stay on the server. */
export type StoredPlanRead = Pick<RoadmapPlanRead, "plan" | "findings" | "held" | "window" | "ownPagesReason">;

export type StoredPriorities = {
  clientKey: string;
  version: number;
  focusKey: string;
  read: StoredPlanRead;
  /** The published AI run the list was built from. */
  sourceRunId: string | null;
  /** When the list was last built (hourly list rebuilds move this). */
  builtAt: string;
  /** When the AI inputs were last read (on publish). */
  aiBuiltAt: string | null;
};

export type StoredPrioritiesRead =
  | { phase: "off" }
  | { phase: "loading" }
  /** The table is not there yet (migration not applied). */
  | { phase: "missing" }
  /** No usable row: none saved, another version, or the read failed. */
  | { phase: "none"; reason: string }
  /** A row saved from another published run than the one live now. */
  | { phase: "stale"; stored: StoredPriorities; publishedRunId: string }
  | { phase: "ready"; stored: StoredPriorities; publishedDay: string | null };

export function prioritiesStoreEnabled(value: string | undefined = process.env.NEXT_PUBLIC_PRIORITIES_STORE): boolean {
  return value === "on";
}

/** "brand", or "category:<key>" for a staff focus. */
export function priorityFocusKey(focus: PlanFocus): string {
  return focus.kind === "category" ? `category:${focus.key}` : "brand";
}

export function storedPlanRead(read: RoadmapPlanRead): StoredPlanRead {
  return { plan: read.plan, findings: read.findings, held: read.held, window: read.window, ownPagesReason: read.ownPagesReason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A row as PostgREST returns it, or null when it does not have the saved shape. */
export function parseStoredRow(row: unknown): StoredPriorities | null {
  if (!isRecord(row)) return null;
  const plan = row.plan;
  if (!isRecord(plan) || !Array.isArray(plan.plan) || !Array.isArray(plan.findings) || !Array.isArray(plan.held)) return null;
  if (typeof row.client_key !== "string" || typeof row.store_version !== "number" || typeof row.focus_key !== "string") return null;
  if (typeof row.built_at !== "string") return null;
  return {
    clientKey: row.client_key,
    version: row.store_version,
    focusKey: row.focus_key,
    read: {
      plan: plan.plan as StoredPlanRead["plan"],
      findings: plan.findings as StoredPlanRead["findings"],
      held: plan.held as StoredPlanRead["held"],
      window: (isRecord(plan.window) ? plan.window : null) as StoredPlanRead["window"],
      ownPagesReason: typeof plan.ownPagesReason === "string" ? plan.ownPagesReason : "",
    },
    sourceRunId: typeof row.source_run_id === "string" ? row.source_run_id : null,
    builtAt: row.built_at,
    aiBuiltAt: typeof row.ai_built_at === "string" ? row.ai_built_at : null,
  };
}

/** PostgREST's "no such table" (PGRST205, or 42P01 from Postgres). */
export function isMissingTableError(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /could not find the table|does not exist/i.test(error.message ?? "");
}

type ReadResult = { data: unknown; error: { code?: string | null; message?: string | null } | null };

/** The one query the read makes, so tests pass a fixture instead of a Supabase client. */
export type PrioritiesReadClient = {
  schema: (name: string) => {
    from: (table: string) => {
      select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => PromiseLike<ReadResult> } };
    };
  };
};

/**
 * The saved row for a client, checked against the published run live now. `published` is the
 * small published-run row read (loadPublishedRunRow); a row from an earlier run reads as stale.
 */
export async function loadStoredPriorities(
  client: PrioritiesReadClient,
  clientKey: string,
  published: () => Promise<Pick<AiCurrentRun, "audit_run_id" | "published_at" | "completed_at"> | null>,
): Promise<StoredPrioritiesRead> {
  try {
    const [result, run] = await Promise.all([
      client.schema(PRIORITIES_SCHEMA).from(PRIORITIES_TABLE).select(PRIORITIES_VIEWER_COLUMNS).eq("client_key", clientKey).maybeSingle(),
      published().catch(() => null),
    ]);
    if (result.error) {
      return isMissingTableError(result.error) ? { phase: "missing" } : { phase: "none", reason: result.error.message ?? "read failed" };
    }
    if (!result.data) return { phase: "none", reason: "no saved list" };
    const stored = parseStoredRow(result.data);
    if (!stored) return { phase: "none", reason: "unreadable row" };
    if (stored.version !== PRIORITIES_STORE_VERSION) return { phase: "none", reason: `saved as version ${stored.version}` };
    if (run && stored.sourceRunId && run.audit_run_id !== stored.sourceRunId) {
      return { phase: "stale", stored, publishedRunId: run.audit_run_id };
    }
    return { phase: "ready", stored, publishedDay: run ? utcDay(run.published_at ?? run.completed_at) : null };
  } catch (error) {
    return { phase: "none", reason: error instanceof Error ? error.message : String(error) };
  }
}

/** What the viewer has picked: only the default selection may show the saved list. */
export type PlanSelection = {
  mode: Pick<HistoryMode, "kind">;
  /** The window's last day when the viewer moved it; null or the published day is the default. */
  windowEnd: string | null;
  engines: EngineGroupChoice;
  /** The labeled sample copy (?ai-history=fixture) never reads the saved list. */
  source: "live" | "fixture";
  focusKey: string;
};

/** The saved list, when it was built for exactly what the viewer is looking at; otherwise null. */
export function usableStoredPlan(stored: StoredPrioritiesRead, selection: PlanSelection): StoredPriorities | null {
  if (stored.phase !== "ready") return null;
  if (selection.source !== "live") return null;
  if (selection.mode.kind !== "month") return null;
  if (selection.engines !== DEFAULT_ENGINE_GROUP_CHOICE) return null;
  if (selection.windowEnd && stored.publishedDay && selection.windowEnd !== stored.publishedDay) return null;
  if (stored.stored.focusKey !== selection.focusKey) return null;
  return stored.stored;
}

/** Where the list on screen came from, for a data attribute and the tests. */
export type PlanOrigin = { kind: "live" } | { kind: "saved"; builtAt: string; sourceRunId: string | null };

/**
 * The saved list first, then the live plan once every read it ranks has settled (the live reads
 * keep running in the background and replace the saved list when they land). Ignored and Done
 * still apply downstream, on whichever list this returns.
 */
export function chooseRoadmapPlan<T extends RoadmapPlanRead & { settled: boolean }>(
  live: T,
  saved: StoredPriorities | null,
): T & { origin: PlanOrigin } {
  if (live.settled || !saved) return { ...live, origin: { kind: "live" } };
  return {
    ...live,
    ...saved.read,
    // The saved list ranked the source actions and both 30-day windows already.
    sources: { phase: "ready", snapshots: [], failed: 0 },
    settled: true,
    origin: { kind: "saved", builtAt: saved.builtAt, sourceRunId: saved.sourceRunId },
  };
}
