import type { AiCallRow, AiProbeRow, AiSearchSnapshot } from "@/lib/ai-search/types";

/**
 * FDD A-13: an AI engine error is never counted as an answer.
 *
 * Some collectors saved an engine's error text as an answer ("Delegation processing failed: Maximum
 * concurrent chats", "You have no credits remaining", Gemini's "I encountered an error…", an empty
 * reply), counted as "no clear leader". The database marks those calls in
 * command.ai_engine_error_marks, and each client's schema shows them in the view below
 * (supabase/migrations/20261207160258_ai_engine_error_marks.sql). Every reader turns a marked call,
 * or a call whose loaded answer text matches a pattern, into an error call before any figure counts
 * it, and moves it from the run's answered count to its error count.
 */

export const ENGINE_ERROR_VIEW = "canvas_ai_error_calls";

export type EngineErrorPattern = { key: string; label: string; regex: string; priority: number };

/**
 * Equal to the seed of command.ai_engine_error_patterns (scripts/engine-errors.test.ts checks it).
 * Postgres matches with ~*, where '.' also matches a newline; here the flags are "is".
 */
export const ENGINE_ERROR_PATTERNS: readonly EngineErrorPattern[] = [
  {
    key: "api_concurrent_chats",
    label: "Engine busy: too many chats open at once",
    regex: String.raw`^\s*\**\s*Delegation processing failed:?\**\s*Maximum concurrent chats`,
    priority: 10,
  },
  {
    key: "api_no_credits",
    label: "Engine account out of credits",
    regex: String.raw`^\s*\**\s*Delegation processing failed:?\**\s*You have no credits remaining`,
    priority: 20,
  },
  {
    key: "api_delegation_failed",
    label: "Engine call failed",
    regex: String.raw`^\s*\**\s*Delegation processing failed`,
    priority: 30,
  },
  {
    key: "chat_ui_error",
    label: "Chat app error message",
    regex: String.raw`^\s*(I encountered an error doing what you asked|I seem to be encountering an error|Sorry, something went wrong|I['’]m having a hard time fulfilling your request).{0,80}$`,
    priority: 40,
  },
  { key: "empty_answer", label: "Empty answer", regex: String.raw`^\s*$`, priority: 50 },
];

const COMPILED = [...ENGINE_ERROR_PATTERNS]
  .sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key))
  .map((pattern) => ({ pattern, re: new RegExp(pattern.regex, "is") }));

/** The first pattern an answer text matches, else null. A null text reads as empty. */
export function engineErrorOf(text: string | null | undefined): EngineErrorPattern | null {
  const value = text ?? "";
  return COMPILED.find(({ re }) => re.test(value))?.pattern ?? null;
}

export type EngineErrorMark = {
  id: string;
  audit_run_id: string | null;
  sim_id: number | null;
  pattern_key: string;
  label: string | null;
};

export type EngineErrorIndex = {
  /** Marks by the stored call id. */
  ids: ReadonlyMap<string, EngineErrorMark>;
  /** Marks by "run:sim", for fact-check rows, which carry no call id. */
  bySim: ReadonlyMap<string, EngineErrorMark>;
  /** Marked calls per run: each was stored as answered. */
  perRun: ReadonlyMap<string, number>;
};

export const NO_ENGINE_ERRORS: EngineErrorIndex = { ids: new Map(), bySim: new Map(), perRun: new Map() };

const simKey = (runId: string, simId: number) => `${runId}:${simId}`;

/** Rows the reader understands. A row without an id or pattern is dropped, never guessed. */
export function indexEngineErrorMarks(data: unknown): EngineErrorIndex {
  if (!Array.isArray(data)) return NO_ENGINE_ERRORS;
  const ids = new Map<string, EngineErrorMark>();
  const bySim = new Map<string, EngineErrorMark>();
  const perRun = new Map<string, number>();
  for (const raw of data as Array<Record<string, unknown>>) {
    if (typeof raw?.id !== "string" || typeof raw.pattern_key !== "string" || ids.has(raw.id)) continue;
    const mark: EngineErrorMark = {
      id: raw.id,
      audit_run_id: typeof raw.audit_run_id === "string" ? raw.audit_run_id : null,
      sim_id: typeof raw.sim_id === "number" ? raw.sim_id : null,
      pattern_key: raw.pattern_key,
      label: typeof raw.label === "string" ? raw.label : null,
    };
    ids.set(mark.id, mark);
    if (mark.audit_run_id) {
      perRun.set(mark.audit_run_id, (perRun.get(mark.audit_run_id) ?? 0) + 1);
      if (mark.sim_id != null) bySim.set(simKey(mark.audit_run_id, mark.sim_id), mark);
    }
  }
  return { ids, bySim, perRun };
}

type PageResult = PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** The slice of the Supabase client the mark read uses. The canvas, history and test clients all fit. */
export type EngineErrorReadClient = {
  from: (view: string) => {
    select: (columns: string) => {
      order: (column: string, options?: { ascending?: boolean }) => { range: (from: number, to: number) => PageResult };
    };
  };
};

const PAGE = 1000;
const MAX_PAGES = 50;

/** Shown in the tooltip of every figure left out because the engine-error list did not load. */
export const ENGINE_ERROR_LIST_FAILED = "The engine-error list did not load, so this figure is not shown. Reload the page to try again.";

/** The list failed twice. Every read that counts engine errors fails with it, so no figure is drawn from a partial list. */
export class EngineErrorListFailed extends Error {
  constructor() {
    super(ENGINE_ERROR_LIST_FAILED);
    this.name = "EngineErrorListFailed";
  }
}

/** True for the message a failed engine-error list leaves on a read. */
export function isEngineErrorListFailure(message: string | null | undefined): boolean {
  return typeof message === "string" && message.includes(ENGINE_ERROR_LIST_FAILED);
}

/** A failed page is asked for once more after this pause. */
export const ENGINE_ERROR_RETRY_PAUSE_MS = 1500;

type ListRead = { marks: Promise<EngineErrorIndex>; firstPage: Promise<void> };
const reads = new WeakMap<object, ListRead>();

/** Runs one read, for example inside the shared limit on reads open at once. */
export type MarkReadLimit = <T>(task: () => PromiseLike<T>) => Promise<T>;
export type MarkReadOptions = { retryPauseMs?: number };

const unlimited: MarkReadLimit = (task) => Promise.resolve(task());
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A client schema without the view has no marks; that is not a failed read. */
function viewMissing(error: { message: string; code?: string }): boolean {
  const message = String(error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" || error.code === "PGRST205" || message.includes("does not exist") || message.includes("schema cache")
  );
}

type Page = { rows: unknown[] } | "missing" | "failed";

async function readPage(client: EngineErrorReadClient, limit: MarkReadLimit, from: number): Promise<Page> {
  try {
    const { data, error } = await limit(() =>
      client
        .from(ENGINE_ERROR_VIEW)
        .select("id,audit_run_id,sim_id,pattern_key,label")
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1),
    );
    if (error) return viewMissing(error) ? "missing" : "failed";
    return Array.isArray(data) ? { rows: data } : "failed";
  } catch {
    return "failed";
  }
}

async function readMarks(
  client: EngineErrorReadClient,
  limit: MarkReadLimit,
  retryPauseMs: number,
  firstPageBack: () => void,
): Promise<EngineErrorIndex> {
  try {
    const rows: unknown[] = [];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      let read = await readPage(client, limit, page * PAGE);
      if (read === "failed") {
        await pause(retryPauseMs);
        read = await readPage(client, limit, page * PAGE);
      }
      // A partial list would count some engine errors as answers, so a page that failed twice fails the list.
      if (read === "failed") throw new EngineErrorListFailed();
      // No view in this client schema: the loaded answer texts are still checked against the patterns.
      if (read === "missing") return NO_ENGINE_ERRORS;
      if (page === 0) firstPageBack();
      rows.push(...read.rows);
      if (read.rows.length < PAGE) break;
    }
    return indexEngineErrorMarks(rows);
  } finally {
    firstPageBack();
  }
}

/**
 * The client schema's marked calls, read once per client per page load (pages go through `limit`,
 * the caller's limit on reads open at once). A failed page is retried once; a list that still fails
 * rejects with EngineErrorListFailed and is not kept, so the next ask reads again.
 */
export function loadEngineErrorMarks(
  client: unknown,
  limit: MarkReadLimit = unlimited,
  options: MarkReadOptions = {},
): Promise<EngineErrorIndex> {
  if (!client || typeof client !== "object") return Promise.resolve(NO_ENGINE_ERRORS);
  const known = reads.get(client);
  if (known) return known.marks;
  let firstPageBack = () => {};
  const firstPage = new Promise<void>((resolve) => {
    firstPageBack = resolve;
  });
  const marks = readMarks(client as EngineErrorReadClient, limit, options.retryPauseMs ?? ENGINE_ERROR_RETRY_PAUSE_MS, firstPageBack);
  const entry: ListRead = { marks, firstPage };
  reads.set(client, entry);
  marks.catch(() => {
    if (reads.get(client) === entry) reads.delete(client);
  });
  return marks;
}

/**
 * Settles when the first page of the list being read is back (or the list failed). Reads that load
 * the database heavily wait on it, so they do not push the list read into the statement time limit.
 * Settles at once when no list read is under way. Never rejects.
 */
export function engineErrorFirstPage(client: unknown): Promise<void> {
  const known = client && typeof client === "object" ? reads.get(client) : undefined;
  return known ? known.firstPage : Promise.resolve();
}

function errorLabel(mark: EngineErrorMark | null, pattern: EngineErrorPattern | null): string {
  return mark?.label ?? pattern?.label ?? ENGINE_ERROR_PATTERNS.find((p) => p.key === mark?.pattern_key)?.label ?? "Engine error";
}

/** The answer text when the read loaded it; undefined when the read left it on the server. */
function loadedText(row: object): string | null | undefined {
  return (row as { answer_text?: string | null }).answer_text;
}

function matchOf(index: EngineErrorIndex, row: { audit_run_id: string; sim_id: number }, id: string | null, text: string | null | undefined) {
  const mark = (id ? index.ids.get(id) : undefined) ?? index.bySim.get(simKey(row.audit_run_id, row.sim_id)) ?? null;
  const pattern = text === undefined ? null : engineErrorOf(text);
  return mark || pattern ? { mark, pattern } : null;
}

/** A stored answer that is an engine error becomes an error call. Anything else is returned unchanged. */
export function asEngineErrorCall<T extends AiCallRow>(row: T, index: EngineErrorIndex): T {
  if (row.call_status !== "answered") return row;
  const hit = matchOf(index, row, row.id, loadedText(row));
  if (!hit) return row;
  return {
    ...row,
    call_status: "error",
    outcome: "error",
    primary_brand: null,
    error_message: errorLabel(hit.mark, hit.pattern),
  };
}

export function asEngineErrorProbe<T extends AiProbeRow>(row: T, index: EngineErrorIndex): T {
  if (row.call_status !== "answered") return row;
  const hit = matchOf(index, row, null, loadedText(row));
  return hit ? { ...row, call_status: "error" } : row;
}

type RunCounts = { audit_run_id: string; answered_calls: number | null; error_calls: number | null };

/** Moves a run's marked calls from its answered count to its error count. */
export function withEngineErrorCounts<T extends RunCounts>(run: T, index: EngineErrorIndex): T {
  const moved = index.perRun.get(run.audit_run_id) ?? 0;
  if (moved === 0 || run.answered_calls == null) return run;
  return {
    ...run,
    answered_calls: Math.max(0, run.answered_calls - moved),
    error_calls: (run.error_calls ?? 0) + Math.min(moved, run.answered_calls),
  };
}

/**
 * The snapshot every AI figure reads, with engine errors counted as error calls. `runCounts` false
 * leaves the run's counts alone when they came from a run list that already moved them.
 */
export function withoutEngineErrors(
  snapshot: AiSearchSnapshot,
  index: EngineErrorIndex,
  { runCounts = true }: { runCounts?: boolean } = {},
): AiSearchSnapshot {
  return {
    ...snapshot,
    run: runCounts ? withEngineErrorCounts(snapshot.run, index) : snapshot.run,
    calls: snapshot.calls.map((row) => asEngineErrorCall(row, index)),
    probes: snapshot.probes.map((row) => asEngineErrorProbe(row, index)),
  };
}
