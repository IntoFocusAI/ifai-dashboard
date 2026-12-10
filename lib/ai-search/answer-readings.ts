import { aliasName, brandAliasBook, type AliasBook, type AliasRule } from "@/lib/ai-search/brand-aliases";
import { brandFoldKey } from "@/lib/ai-search/brand-fold";
import { activeClientKey } from "@/lib/client/active-client";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import { browserWindowReadings, outcomeRowOf, type ReadingSpan, type WindowReadings } from "@/lib/ai-search/readings-window";
import type { AiCallRow, AiSearchSnapshot, CallReading, RunReadingState } from "@/lib/ai-search/types";

/**
 * FDD A-12: wins and rivals from what each answer recommends (docs/a12-plan.md, section 5).
 *
 * The answer brand reader stores one reading per counted answer in command.ai_answer_readings.
 * public.ai_answer_reading_outcomes turns each into win / loss / no clear pick / not an answer, with
 * the client's brand family applied (command.client_brand_family). Every AI snapshot loader passes
 * its run through withAnswerReadings, so each figure (headline rates, Competitive Radar, briefing
 * deck, CSV exports, Engine Comparison) reads the same rows:
 *
 *   win            -> outcome fender_win,     primary_brand = the recommended brand
 *   loss           -> outcome competitor_win, primary_brand = the recommended rival
 *   no clear pick  -> outcome unresolved      (shown as "No clear pick", N of M)
 *   not an answer  -> an error call, as A-13 engine errors are
 *   a type that does not count (shopping guidance, product fact) -> not_scored, never a win or loss
 *
 * Read answers only (Brian Magazu, 9 Dec 2026, replacing the whole-run coverage gate): every answer
 * with a finished reading counts what it recommends, in every run. An answered call of a counted
 * type with no finished reading yet (runs before 9 Nov, or a reading still missing) is `unread`:
 * it is in no win, loss or no-clear-pick count, and figures show the asterisk with N of M answers
 * read. When the reader fills a missing reading, the figure fills in with no other change.
 * Coverage (public.ai_answer_reading_coverage_counted's rule, applied to the run's own calls) still
 * says whether the run is fully read. A failed read never throws: the run keeps the stored figure
 * (basis named_most), as before.
 *
 * A loss's rival is counted under the brand it is an alias, typo or sub-brand of ("Paul Reed Smith" as PRS,
 * "ESP LTD" as ESP; lib/ai-search/brand-aliases.ts, from public.ai_answer_brand_names and
 * public.brand_alias_rules_list). Only the rival's name changes: a win stays a win and a loss a loss. The
 * reading keeps the name the answer used.
 */

export const COUNTED_TYPES: ReadonlySet<string> = new Set([
  "unbranded_discovery",
  "branded_consideration",
  "brand_associated_discovery",
]);

const FINISHED = new Set(["read", "error_text", "empty"]);

/** One row of public.ai_answer_reading_outcomes. */
export type OutcomeRow = {
  call_id: string;
  prompt_key: string | null;
  question_type: string | null;
  status: string;
  recommended_brand: string | null;
  pick_rule: number | null;
  certainty: string | null;
  outcome: CallReading["outcome"] | null;
};

const NOT_AN_ANSWER = "Engine error text or an empty answer (A-12 reading)";

function counts(row: AiCallRow, types: ReadonlyMap<string, string>): string | null {
  return (row.prompt_key && types.get(row.prompt_key)) || null;
}

/** Answered calls of a counted type, and how many have a finished reading. */
export function runCoverage(
  calls: readonly AiCallRow[],
  readings: ReadonlyMap<string, OutcomeRow>,
  types: ReadonlyMap<string, string>,
): { counted: number; covered: number } {
  let counted = 0;
  let covered = 0;
  for (const row of calls) {
    if (row.prompt_kind !== "commercial" || row.call_status !== "answered") continue;
    const type = counts(row, types);
    if (!type || !COUNTED_TYPES.has(type)) continue;
    counted += 1;
    const reading = readings.get(row.id);
    if (reading && FINISHED.has(reading.status) && (reading.status !== "read" || reading.outcome)) covered += 1;
  }
  return { counted, covered };
}

function readCall(
  row: AiCallRow,
  readings: ReadonlyMap<string, OutcomeRow>,
  types: ReadonlyMap<string, string>,
  rivals?: AliasBook | null,
): AiCallRow {
  if (row.prompt_kind !== "commercial") return row;
  const type = counts(row, types);
  const typed: AiCallRow = { ...row, question_type: type };
  if (row.call_status !== "answered") return typed;
  if (!type || !COUNTED_TYPES.has(type)) return { ...typed, outcome: "not_scored", primary_brand: null, reading: null };
  const reading = readings.get(row.id);
  if (!reading?.outcome) return { ...typed, outcome: "unread", primary_brand: null, reading: null };
  const base: CallReading = {
    outcome: reading.outcome,
    recommended_brand: reading.recommended_brand,
    pick_rule: reading.pick_rule,
    certainty: reading.certainty,
  };
  switch (reading.outcome) {
    case "win":
      return { ...typed, outcome: "fender_win", primary_brand: reading.recommended_brand, reading: base };
    case "loss":
      return {
        ...typed,
        outcome: "competitor_win",
        primary_brand: (rivals && aliasName(rivals, reading.recommended_brand)) ?? reading.recommended_brand,
        reading: base,
      };
    case "no_clear_pick":
      return { ...typed, outcome: "unresolved", primary_brand: null, reading: base };
    case "not_an_answer":
      return { ...typed, call_status: "error", outcome: "error", primary_brand: null, error_message: NOT_AN_ANSWER, reading: base };
  }
}

/**
 * The run counted from its readings: read answers count what they recommend, unread counted answers
 * are left out (basis partial until every one is read). An empty type list means the question store
 * could not be read: the run is unchanged (basis named_most).
 */
export function applyAnswerReadings(
  snapshot: AiSearchSnapshot,
  readings: ReadonlyMap<string, OutcomeRow>,
  types: ReadonlyMap<string, string>,
  rivals?: AliasBook | null,
): AiSearchSnapshot {
  const { counted, covered } = runCoverage(snapshot.calls, readings, types);
  if (types.size === 0) return { ...snapshot, answerReadings: { basis: "named_most", counted, covered } };
  const state: RunReadingState = { basis: covered === counted ? "readings" : "partial", counted, covered };
  return { ...snapshot, calls: snapshot.calls.map((row) => readCall(row, readings, types, rivals)), answerReadings: state };
}

// Reads ---------------------------------------------------------------------------------------------

type RpcResult = PromiseLike<{ data: unknown; error: { message: string } | null; count?: number | null }>;

/** The slice of the public Supabase client these reads use, so tests can pass a fake. */
export type ReadingsClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
    /** `count: "exact"` asks for the total row count beside the first page. */
    options?: { count?: "exact" },
  ) => RpcResult & { range?: (from: number, to: number) => RpcResult };
};

const PAGE = 1000;
const MAX_PAGES = 40;
async function readOutcomes(client: ReadingsClient, clientKey: string, from: string, to: string): Promise<Map<string, OutcomeRow>> {
  const out = new Map<string, OutcomeRow>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const call = client.rpc("ai_answer_reading_outcomes", { p_client_key: clientKey, p_from: from, p_to: to });
    const { data, error } = await (call.range ? call.range(page * PAGE, page * PAGE + PAGE - 1) : call);
    if (error || !Array.isArray(data)) throw new Error(error?.message ?? "readings read failed");
    for (const raw of data as Array<Record<string, unknown>>) {
      const row = outcomeRowOf(raw);
      if (row) out.set(row.call_id, row);
    }
    if (data.length < PAGE || !call.range) break;
  }
  return out;
}

const typeReads = new Map<string, Promise<Map<string, string>>>();

async function readTypes(client: ReadingsClient, clientKey: string): Promise<Map<string, string>> {
  const { data, error } = await client.rpc("client_questions_list", { p_client_key: clientKey });
  if (error || !Array.isArray(data)) throw new Error(error?.message ?? "question store read failed");
  const types = new Map<string, string>();
  for (const row of data as Array<{ prompt_key?: unknown; question_type?: unknown }>) {
    if (typeof row?.prompt_key === "string" && typeof row.question_type === "string") types.set(row.prompt_key, row.question_type);
  }
  return types;
}

function questionTypes(client: ReadingsClient, clientKey: string): Promise<Map<string, string>> {
  const known = typeReads.get(clientKey);
  if (known) return known;
  const read = readTypes(client, clientKey);
  typeReads.set(clientKey, read);
  read.catch(() => typeReads.delete(clientKey));
  return read;
}

const aliasReads = new Map<string, Promise<AliasBook | null>>();

/** The rivals' alias book: the client's brand counts and staff rules, ESP LTD under ESP. Null when unread. */
async function readRivalAliases(client: ReadingsClient, clientKey: string): Promise<AliasBook | null> {
  const [names, rules] = await Promise.all([
    client.rpc("ai_answer_brand_names", { p_client_key: clientKey }),
    client.rpc("brand_alias_rules_list", { p_client_key: clientKey }),
  ]);
  if (names.error || !Array.isArray(names.data)) return null;
  const rows = names.data as Array<{ spelling?: unknown; n?: unknown; in_family?: unknown }>;
  const family = new Set<string>();
  const counted: Array<[string, number]> = [];
  for (const r of rows) {
    if (typeof r?.spelling !== "string") continue;
    if (r.in_family) family.add(brandFoldKey(r.spelling));
    else counted.push([r.spelling, Number(r.n) || 0]);
  }
  const staff = !rules.error && Array.isArray(rules.data) ? (rules.data as AliasRule[]) : [];
  return brandAliasBook(counted, staff, { families: true, keepOut: family });
}

function rivalAliases(client: ReadingsClient, clientKey: string): Promise<AliasBook | null> {
  const known = aliasReads.get(clientKey);
  if (known) return known;
  const read = readRivalAliases(client, clientKey)
    .catch(() => null)
    .then((book) => {
      if (!book) aliasReads.delete(clientKey);
      return book;
    });
  aliasReads.set(clientKey, read);
  return read;
}

/** The first and last call time of a run, as [from, to) for the outcomes function. */
export function callSpan(calls: readonly AiCallRow[]): { from: string; to: string } | null {
  let min = Infinity;
  let max = -Infinity;
  for (const row of calls) {
    const t = row.created_at ? Date.parse(row.created_at) : NaN;
    if (Number.isNaN(t)) continue;
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  if (!Number.isFinite(min)) return null;
  return { from: new Date(min).toISOString(), to: new Date(max + 1).toISOString() };
}

export type AnswerReadingDeps = {
  client?: ReadingsClient | null;
  clientKey?: string;
  /** The window reads to take the run's readings from. Defaults to the browser's; null reads the run's own span. */
  windows?: WindowReadings | null;
};

/**
 * The run's readings: out of the window read that covers its span when there is one (the same rows,
 * read once for the whole window), else its own read. A failed window read falls back to the run's own.
 */
async function runOutcomes(
  client: ReadingsClient,
  clientKey: string,
  span: ReadingSpan,
  windows: WindowReadings | null,
): Promise<Map<string, OutcomeRow>> {
  const shared = windows?.outcomesFor(clientKey, span) ?? null;
  if (shared) {
    try {
      return await shared;
    } catch {
      // Fall through to the run's own read.
    }
  }
  return readOutcomes(client, clientKey, span.from, span.to);
}

/**
 * Starts one read of the readings for a whole window, so the runs loaded next take theirs from it
 * instead of each asking for its own overlapping span. Browser only; a no-op on a server. Never throws.
 */
export function preloadAnswerReadings(span: ReadingSpan | null, deps: AnswerReadingDeps = {}): void {
  try {
    const windows = deps.windows === undefined ? browserWindowReadings : deps.windows;
    const client = deps.client === undefined ? defaultClient() : deps.client;
    if (!span || !windows || !client) return;
    windows.preload(client, deps.clientKey ?? activeClientKey(), span);
  } catch {
    // The runs read their own spans.
  }
}

function defaultClient(): ReadingsClient | null {
  try {
    return getPublicCanvasSupabase() as unknown as ReadingsClient;
  } catch {
    return null;
  }
}

/** The run's snapshot with A-12 readings switched on when its counted answers are all read. Never throws. */
export async function withAnswerReadings(snapshot: AiSearchSnapshot, deps: AnswerReadingDeps = {}): Promise<AiSearchSnapshot> {
  const fallback: AiSearchSnapshot = { ...snapshot, answerReadings: { basis: "named_most", counted: 0, covered: 0 } };
  try {
    const clientKey = deps.clientKey ?? activeClientKey();
    const client = deps.client === undefined ? defaultClient() : deps.client;
    const span = callSpan(snapshot.calls);
    if (!client || !span) return note(clientKey, snapshot.run.audit_run_id, fallback);
    const [types, readings, rivals] = await Promise.all([
      questionTypes(client, clientKey),
      runOutcomes(client, clientKey, span, deps.windows === undefined ? browserWindowReadings : deps.windows),
      rivalAliases(client, clientKey),
    ]);
    return note(clientKey, snapshot.run.audit_run_id, applyAnswerReadings(snapshot, readings, types, rivals));
  } catch {
    return fallback;
  }
}

// Which basis the loaded runs use, for the words on screen --------------------------------------------

const runBases = new Map<string, Map<string, RunReadingState["basis"]>>();

function note(clientKey: string, runId: string, snapshot: AiSearchSnapshot): AiSearchSnapshot {
  const runs = runBases.get(clientKey) ?? new Map<string, RunReadingState["basis"]>();
  runs.set(runId, snapshot.answerReadings?.basis ?? "named_most");
  runBases.set(clientKey, runs);
  return snapshot;
}

export type WinBasis = "readings" | "named_most" | "mixed";

/** How the runs loaded for this client count wins: all from readings, none, or some of each. */
export function winBasis(clientKey: string = safeClientKey()): WinBasis {
  const runs = [...(runBases.get(clientKey)?.values() ?? [])];
  if (runs.length === 0 || runs.every((b) => b === "named_most")) return "named_most";
  return runs.every((b) => b === "readings") ? "readings" : "mixed";
}

/** The window's basis from the snapshots shown: the same rule, for one selection. */
export function windowBasis(snapshots: readonly AiSearchSnapshot[]): WinBasis {
  const bases = snapshots.map((s) => s.answerReadings?.basis ?? "named_most");
  if (bases.length === 0 || bases.every((b) => b === "named_most")) return "named_most";
  return bases.every((b) => b === "readings") ? "readings" : "mixed";
}

function safeClientKey(): string {
  try {
    return activeClientKey();
  } catch {
    return "";
  }
}

/** "recommended" once runs read from A-12 ("recommended*" when some loaded runs still count named most). */
export function winVerb(): string {
  const basis = winBasis();
  return basis === "named_most" ? "named most" : basis === "mixed" ? "recommended*" : "recommended";
}

/** "no clear leader" on the fallback, "no clear pick" once runs read from A-12. */
export function noPickWords(): string {
  return winBasis() === "named_most" ? "no clear leader" : "no clear pick";
}

/**
 * The no-clear-pick count beside a rate: "412 of 3,444 with no clear pick" once runs read from A-12,
 * the old "412 with no clear leader" on the fallback.
 */
export function noPickPart(unresolved: number, answered: number): string {
  const n = unresolved.toLocaleString("en-US");
  if (winBasis() === "named_most") return `${n} with no clear leader`;
  return `${n} of ${answered.toLocaleString("en-US")} with no clear pick`;
}

/** The asterisk note for a window where some answers are not read yet (left out, not counted by named most). */
export const MIXED_BASIS_NOTE =
  "* Some answers in this selection are not read yet. They are left out until they are read; every other answer counts the brand it recommends.";

/** One unread answer, in the Run Details outcome column and filter. */
export const UNREAD_LABEL = "Not read yet";

/**
 * The asterisk tooltip on a win figure with unread answers left out. The title and the sentence are
 * Head to head's (C-05, Worker 37.9); the "N of M answers read" line leads.
 */
export const UNREAD_TIP_TITLE = "Runs not fully read";

export function unreadTip(read: number, unread: number): string {
  const f = (n: number) => n.toLocaleString("en-US");
  return `${f(read)} of ${f(read + unread)} answers read. ${f(unread)} answers in this selection are left out: their runs are not fully read yet (runs before 9 Nov, or a run with a reading still missing), so they would count the brand named most instead of the brand the answer recommends.`;
}

/** Test hook: forget which runs were loaded. */
export function resetWinBasis(): void {
  runBases.clear();
  typeReads.clear();
}
