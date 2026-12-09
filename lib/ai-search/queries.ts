import { withAnswerReadings } from "@/lib/ai-search/answer-readings";
import { loadEngineErrorMarks, withoutEngineErrors } from "@/lib/ai-search/engine-errors";
import {
  isCatalogProbe,
  PROBE_CATALOG_COLUMNS,
  PROBE_COVERAGE_COLUMNS,
  PROBE_COVERAGE_VIEW,
} from "@/lib/ai-search/probe-catalog";
import { ensureSiteTypes } from "@/lib/ai-search/site-types";
import type {
  AiCallRow,
  AiCitationRow,
  AiCurrentRun,
  AiProbeCoverageRow,
  AiProbeRow,
  AiSearchRead,
  AiSearchSnapshot,
} from "@/lib/ai-search/types";

export const AI_CALL_COLUMNS =
  "id,audit_run_id,sim_id,engine,model,category,prompt,prompt_key,prompt_kind,call_status,outcome,primary_brand,material_hallucination,hallucination_evidence,root_cause,remediation_patch,error_message,attempt_no,repeat_no,created_at";

export const AI_PROBE_COLUMNS = `audit_run_id,sim_id,prompt_key,prompt,engine,model,call_status,material_hallucination,hallucination_evidence,verified_claim,verified_source_url,verified_at,created_at,${PROBE_CATALOG_COLUMNS}`;

export const AI_CITATION_COLUMNS =
  "audit_run_id,sim_id,simulation_id,prompt_key,prompt_kind,category,engine,position,url,domain,title";

type ReadResult = PromiseLike<{ data: unknown; error: { message: string } | null }>;

type Ordered = ReadResult & {
  order: (column: string, options?: { ascending?: boolean }) => Ordered;
  range: (from: number, to: number) => ReadResult;
};

/** The slice of the Supabase client these reads use, so tests can pass a fake. */
export type AiReadClient = {
  from: (view: string) => {
    select: (columns: string) => ReadResult & {
      order: (column: string, options?: { ascending?: boolean }) => Ordered;
      eq: (column: string, value: string) => ReadResult;
    };
  };
};

const PAGE = 1000;
const MAX_PAGES = 20;

/**
 * Paged reads need an order that is unique per row. Ties come back in no fixed order,
 * so a page boundary inside a tie reads some rows twice and skips others.
 */
export const AI_READ_ORDER = {
  calls: ["sim_id", "id"],
  probes: ["sim_id"],
  citations: ["sim_id", "position"],
} as const;

async function readAll<T>(
  client: AiReadClient,
  view: string,
  columns: string,
  orderBy: readonly [string, ...string[]],
): Promise<T[]> {
  const rows: T[] = [];
  const [first, ...rest] = orderBy;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE;
    let query = client.from(view).select(columns).order(first, { ascending: true });
    for (const column of rest) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw new Error(`${view}: ${error.message}`);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  return rows;
}

/**
 * The published run's row alone, as loadAiSearchRead reads it, so the date-pill window can start
 * reading its runs while the published run's calls still load. Null when there is not exactly
 * one published run or the read fails; the window then waits for the full read as before.
 */
export async function loadPublishedRunRow(client: AiReadClient): Promise<AiCurrentRun | null> {
  const result = await client.from("canvas_ai_current_run").select("*");
  const runs = (result.data ?? []) as AiCurrentRun[];
  return !result.error && runs.length === 1 ? runs[0] : null;
}

/**
 * One published run and the rows that belong to it. Rows from any other run are
 * dropped here as a second guard on top of the current-run views.
 */
export async function loadAiSearchRead(client: AiReadClient): Promise<AiSearchRead> {
  await ensureSiteTypes(client);
  const runResult = await client.from("canvas_ai_current_run").select("*");
  if (runResult.error) return { phase: "error", message: runResult.error.message };
  const runs = (runResult.data ?? []) as AiCurrentRun[];
  if (runs.length === 0) return { phase: "no-run" };
  if (runs.length > 1) {
    return { phase: "error", message: "canvas_ai_current_run returned more than one run." };
  }
  const run = runs[0];

  try {
    const [calls, probes, citations, engineErrors] = await Promise.all([
      readAll<AiCallRow>(client, "canvas_ai_simulations", AI_CALL_COLUMNS, AI_READ_ORDER.calls),
      readAll<AiProbeRow>(client, "canvas_ai_probes", AI_PROBE_COLUMNS, AI_READ_ORDER.probes),
      readAll<AiCitationRow>(client, "canvas_ai_citations", AI_CITATION_COLUMNS, AI_READ_ORDER.citations),
      loadEngineErrorMarks(client),
    ]);
    const inRun = <T extends { audit_run_id: string }>(rows: T[]) =>
      rows.filter((row) => row.audit_run_id === run.audit_run_id);
    // FDD A-13: an engine error stored as an answer counts as an error call.
    // FDD A-12: wins and rivals from what each read answer recommends; unread answers are left out.
    const snapshot: AiSearchSnapshot = await withAnswerReadings(
      withoutEngineErrors({ run, calls: inRun(calls), probes: inRun(probes), citations: inRun(citations) }, engineErrors),
    );
    if (snapshot.probes.some(isCatalogProbe)) {
      // A failed coverage read is null, never an empty catalog. The run itself still loads.
      const coverage = await client.from(PROBE_COVERAGE_VIEW).select(PROBE_COVERAGE_COLUMNS).eq("audit_run_id", run.audit_run_id);
      snapshot.probeCoverage = coverage.error ? null : inRun((coverage.data ?? []) as AiProbeCoverageRow[]);
    }
    return { phase: "ready", snapshot };
  } catch (error) {
    return { phase: "error", message: error instanceof Error ? error.message : String(error) };
  }
}
