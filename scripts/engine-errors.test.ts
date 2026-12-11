// FDD A-13: an AI engine error is never counted as an answer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadApiRunCatalog, loadApiRunSnapshot } from "../lib/ai-search/api-runs.ts";
import { loadHistoryCatalog, loadHistorySnapshot } from "../lib/ai-search/history-queries.ts";
import {
  ENGINE_ERROR_LIST_FAILED,
  ENGINE_ERROR_PATTERNS,
  ENGINE_ERROR_VIEW,
  EngineErrorListFailed,
  engineErrorFirstPage,
  engineErrorOf,
  indexEngineErrorMarks,
  isEngineErrorListFailure,
  loadEngineErrorMarks,
  withoutEngineErrors,
} from "../lib/ai-search/engine-errors.ts";
import { loadAiSearchRead, type AiReadClient } from "../lib/ai-search/queries.ts";
import { runCompleteness, tallyCommercial } from "../lib/ai-search/run-metrics.ts";
import type { AiCallRow, AiSearchSnapshot } from "../lib/ai-search/types.ts";

const MIGRATION = "supabase/migrations/20261207160258_ai_engine_error_marks.sql";
const RUN = "6a1f0c2e-1111-4c1a-9d2e-0a0b0c0d0e0f";

test("the dashboard's pattern list equals the database's (one list)", () => {
  const sql = readFileSync(MIGRATION, "utf8");
  const seed = sql.slice(sql.indexOf("insert into command.ai_engine_error_patterns"), sql.indexOf("alter table command.ai_engine_error_patterns"));
  const rows = [...seed.matchAll(/\('([a-z_]+)', '((?:[^']|'')*)',\s*'((?:[^']|'')*)', (\d+),/g)].map((m) => ({
    key: m[1],
    label: m[2].replace(/''/g, "'"),
    regex: m[3].replace(/''/g, "'"),
    priority: Number(m[4]),
  }));
  assert.equal(rows.length, 5);
  assert.deepEqual(rows, ENGINE_ERROR_PATTERNS.map(({ key, label, regex, priority }) => ({ key, label, regex, priority })));
});

test("stored error texts match, real answers do not", () => {
  const errors: Array<[string | null, string]> = [
    [
      "**Delegation processing failed:** Maximum concurrent chats (10) reached. Please wait for an active chat to finish. This may be due to a configuration issue, API error, or missing permissions. Check server logs for details.",
      "api_concurrent_chats",
    ],
    [
      "**Delegation processing failed:** You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/. This may be due to a configuration issue.",
      "api_no_credits",
    ],
    ["**Delegation processing failed:** 503 credential validation failed This may be due to a configuration issue.", "api_delegation_failed"],
    ["I encountered an error doing what you asked. Could you try again?", "chat_ui_error"],
    ["I'm having a hard time fulfilling your request. Can I help you with something else instead?", "chat_ui_error"],
    ["I’m having a hard time fulfilling your request. Can I help you with something else instead?", "chat_ui_error"],
    ["I seem to be encountering an error. Can I try something else for you?", "chat_ui_error"],
    ["Sorry, something went wrong. Please try your request again.", "chat_ui_error"],
    ["", "empty_answer"],
    ["  \n ", "empty_answer"],
    [null, "empty_answer"],
  ];
  for (const [text, key] of errors) assert.equal(engineErrorOf(text)?.key, key, String(text));

  const answers = [
    "The Fender Jaguar has a 24-inch (610 mm) scale length.",
    "It has **22 frets**.",
    "Squier is not a cheap unauthorized knockoff. Here is what you need to know: errors in fret work are rare.",
    "Sorry, something went wrong with the older P7 switch for some owners, so Ledlenser redesigned it. The current P7R uses a sealed button and is rated IP68 for dust and water.",
    "If the delegation processing failed on your amp's app, reset it. The Mustang Micro has no tubes.",
  ];
  for (const text of answers) assert.equal(engineErrorOf(text), null, text);
});

type Row = Record<string, unknown>;

/** Reads like the REST API for the views the loaders ask for. */
function fakeClient(tables: Record<string, Row[]>) {
  const views: string[] = [];
  const builder = (view: string, filters: Array<(row: Row) => boolean>): unknown => {
    const rows = () => (tables[view] ?? []).filter((row) => filters.every((f) => f(row)));
    const self: Record<string, unknown> = {
      eq: (column: string, value: unknown) => builder(view, [...filters, (row) => row[column] === value]),
      gte: () => self,
      gt: () => self,
      or: () => self,
      order: () => self,
      limit: (n: number) => Promise.resolve({ data: rows().slice(0, n), error: null }),
      range: (from: number, to: number) => Promise.resolve({ data: rows().slice(from, to + 1), error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null }).then(resolve, reject),
    };
    return self;
  };
  return {
    views,
    client: {
      from: (view: string) => {
        views.push(view);
        return { select: () => builder(view, []) };
      },
    },
  };
}

function call(sim: number, outcome: string, extra: Partial<AiCallRow> = {}): AiCallRow {
  return {
    id: `call-${sim}`,
    audit_run_id: RUN,
    sim_id: sim,
    engine: "openai_api",
    model: null,
    category: "electrics",
    prompt: "Best electric guitar under $900",
    prompt_key: "p01",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome,
    primary_brand: outcome === "fender_win" ? "Fender/Squier" : null,
    material_hallucination: "not_evaluated",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-12-06T06:10:00Z",
    ...extra,
  };
}

/** Four answers, two of them engine errors stored as "no clear leader". */
const CALLS: AiCallRow[] = [call(1, "fender_win"), call(2, "competitor_win"), call(3, "unresolved"), call(4, "unresolved")];
const MARKS: Row[] = [
  { id: "call-3", audit_run_id: RUN, sim_id: 3, pattern_key: "api_concurrent_chats", label: "Engine busy: too many chats open at once" },
  { id: "call-4", audit_run_id: RUN, sim_id: 4, pattern_key: "api_no_credits", label: "Engine account out of credits" },
];
const RUN_ROW = {
  audit_run_id: RUN,
  run_state: "completed",
  collector_version: "v21",
  prompt_set_hash: "h",
  expected_calls: 4,
  attempted_calls: 4,
  answered_calls: 4,
  error_calls: 0,
  started_at: "2026-12-06T06:00:00Z",
  completed_at: "2026-12-06T07:00:00Z",
  published_at: "2026-12-06T07:05:00Z",
  missing_calls: 0,
  is_published: true,
  run_kind: "ai_simulation",
};

test("the published run counts marked engine errors as error calls, not 'no clear leader'", async () => {
  const before = tallyCommercial(CALLS);
  assert.deepEqual([before.answered, before.unresolved, before.errors], [4, 2, 0]);

  const { client, views } = fakeClient({
    canvas_ai_current_run: [RUN_ROW],
    canvas_ai_simulations: CALLS as unknown as Row[],
    canvas_ai_probes: [],
    canvas_ai_citations: [],
    [ENGINE_ERROR_VIEW]: MARKS,
  });
  const read = await loadAiSearchRead(client as unknown as AiReadClient);
  assert.equal(read.phase, "ready");
  if (read.phase !== "ready") return;
  assert.ok(views.includes(ENGINE_ERROR_VIEW));

  const after = tallyCommercial(read.snapshot.calls);
  assert.deepEqual([after.calls, after.answered, after.unresolved, after.errors, after.resolved], [4, 2, 0, 2, 2]);
  assert.equal(after.winPct, 50);
  const errorCall = read.snapshot.calls.find((row) => row.id === "call-3");
  assert.equal(errorCall?.call_status, "error");
  assert.equal(errorCall?.outcome, "error");
  assert.equal(errorCall?.error_message, "Engine busy: too many chats open at once");

  const completeness = runCompleteness(read.snapshot.run, read.snapshot.calls);
  assert.deepEqual([completeness.answered, completeness.errors, completeness.answeredRows], [2, 2, 2]);
});

test("without the marks view, a loaded error text still counts as an error call", () => {
  const snapshot: AiSearchSnapshot = {
    run: RUN_ROW,
    calls: [call(1, "fender_win", { answer_text: "Fender, for its range." }), call(2, "unresolved", { answer_text: "I encountered an error doing what you asked. Could you try again?" })],
    probes: [],
    citations: [],
  };
  const out = withoutEngineErrors(snapshot, indexEngineErrorMarks(null));
  assert.deepEqual(out.calls.map((row) => row.call_status), ["answered", "error"]);
  assert.equal(out.calls[1].error_message, "Chat app error message");
  // Counts move only for stored marks; a text match alone changes the call, not the stored run totals.
  assert.equal(out.run.answered_calls, 4);
});

test("a read without answer text leaves unmarked calls alone when the client has no marks", async () => {
  const { client } = fakeClient({
    canvas_ai_current_run: [RUN_ROW],
    canvas_ai_simulations: CALLS as unknown as Row[],
    canvas_ai_probes: [],
    canvas_ai_citations: [],
  });
  const read = await loadAiSearchRead(client as unknown as AiReadClient);
  assert.equal(read.phase, "ready");
  if (read.phase !== "ready") return;
  assert.deepEqual(read.snapshot.calls.map((row) => row.call_status), ["answered", "answered", "answered", "answered"]);
  assert.equal(read.snapshot.run.answered_calls, 4);
});

test("an API run of engine errors alone is not counted, and its calls are error calls", async () => {
  const apiRun = { ...RUN_ROW, run_kind: "ai_subchat", is_published: false, question_set_match: true, counted: true, repeats: 1 };
  const { client } = fakeClient({
    canvas_ai_api_runs: [{ ...apiRun, answered_calls: 2, error_calls: 0 }],
    canvas_ai_api_calls: [call(3, "unresolved"), call(4, "unresolved")] as unknown as Row[],
    canvas_ai_api_probes: [],
    canvas_ai_api_citations: [],
    [ENGINE_ERROR_VIEW]: MARKS,
  });
  const catalog = await loadApiRunCatalog(client as never);
  assert.equal(catalog.phase, "ready");
  if (catalog.phase !== "ready") return;
  assert.deepEqual([catalog.runs[0].answered_calls, catalog.runs[0].error_calls], [0, 2]);

  const snapshot = await loadApiRunSnapshot(client as never, catalog.runs[0]);
  assert.equal(snapshot.phase, "ready");
  if (snapshot.phase !== "ready") return;
  assert.deepEqual(snapshot.snapshot.calls.map((row) => row.call_status), ["error", "error"]);
  // Counts were moved once, by the run list.
  assert.deepEqual([snapshot.snapshot.run.answered_calls, snapshot.snapshot.run.error_calls], [0, 2]);
});

/** A client whose engine-error list answers each page from `answers`, in the order asked. Other views are empty. */
function listClient(answers: Array<{ data: unknown; error: { message: string; code?: string } | null } | "throw">) {
  const asked: number[] = [];
  const self: Record<string, unknown> = {};
  const empty = () => Promise.resolve({ data: [], error: null });
  Object.assign(self, { eq: () => self, gte: () => self, gt: () => self, or: () => self, order: () => self, limit: empty, range: empty, then: (a: never, b: never) => empty().then(a, b) });
  const client = {
    from: (view: string) => ({
      select: () =>
        view !== ENGINE_ERROR_VIEW
          ? self
          : {
              order: () => ({
                range: (from: number) => {
                  asked.push(from);
                  const answer = answers.shift() ?? { data: [], error: null };
                  if (answer === "throw") throw new TypeError("Failed to fetch");
                  return Promise.resolve(answer);
                },
              }),
            },
    }),
  };
  return { client, asked };
}

const TIMEOUT = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
const FAST = { retryPauseMs: 1 };
const fullPage = (start: number) => Array.from({ length: 1000 }, (_, i) => ({ id: `c${start + i}`, audit_run_id: RUN, sim_id: start + i, pattern_key: "chat_ui_error", label: null }));

test("a failed page of the engine-error list is asked for once more, and the list is whole", async () => {
  const { client, asked } = listClient([TIMEOUT, { data: fullPage(0), error: null }, "throw", { data: MARKS, error: null }]);
  const index = await loadEngineErrorMarks(client, undefined, FAST);
  assert.deepEqual(asked, [0, 0, 1000, 1000]);
  assert.equal(index.ids.size, 1002);
});

test("a page that fails twice fails the list: no partial list, on the first page or a later one", async () => {
  const first = listClient([TIMEOUT, TIMEOUT]);
  await assert.rejects(loadEngineErrorMarks(first.client, undefined, FAST), EngineErrorListFailed);
  assert.deepEqual(first.asked, [0, 0]);
  const second = listClient([{ data: fullPage(0), error: null }, TIMEOUT, TIMEOUT]);
  await assert.rejects(loadEngineErrorMarks(second.client, undefined, FAST), (error: Error) => isEngineErrorListFailure(error.message));
  assert.deepEqual(second.asked, [0, 1000, 1000]);
  const malformed = listClient([{ data: null, error: null }, { data: "x", error: null }]);
  await assert.rejects(loadEngineErrorMarks(malformed.client, undefined, FAST), EngineErrorListFailed);
});

test("a failed list is not kept: the next ask reads again, and a loaded list is read once", async () => {
  const { client, asked } = listClient([TIMEOUT, TIMEOUT, { data: MARKS, error: null }]);
  const [a, b] = await Promise.allSettled([loadEngineErrorMarks(client, undefined, FAST), loadEngineErrorMarks(client, undefined, FAST)]);
  assert.deepEqual([a.status, b.status], ["rejected", "rejected"]);
  assert.deepEqual(asked, [0, 0], "asks made together share one read");
  const index = await loadEngineErrorMarks(client, undefined, FAST);
  assert.equal(index.ids.size, 2);
  await loadEngineErrorMarks(client, undefined, FAST);
  assert.deepEqual(asked, [0, 0, 0]);
});

test("a client schema without the view has no marks, and that is not a failure", async () => {
  const { client, asked } = listClient([{ data: null, error: { code: "PGRST205", message: "Could not find the table in the schema cache" } }]);
  const index = await loadEngineErrorMarks(client, undefined, FAST);
  assert.equal(index.ids.size, 0);
  assert.deepEqual(asked, [0]);
});

test("the first-page signal settles when page one is back, before the list ends, and after a failed list", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const order: string[] = [];
  const client = {
    from: () => ({
      select: () => ({
        order: () => ({
          range: (from: number) =>
            from === 0 ? Promise.resolve({ data: fullPage(0), error: null }) : held.then(() => ({ data: MARKS, error: null })),
        }),
      }),
    }),
  };
  const marks = loadEngineErrorMarks(client, undefined, FAST).then(() => order.push("list"));
  await engineErrorFirstPage(client).then(() => order.push("first page"));
  release();
  await marks;
  assert.deepEqual(order, ["first page", "list"]);
  const failing = listClient([TIMEOUT, TIMEOUT]);
  const failed = loadEngineErrorMarks(failing.client, undefined, FAST).catch(() => order.push("failed"));
  await engineErrorFirstPage(failing.client);
  await failed;
  await engineErrorFirstPage(failing.client);
  await engineErrorFirstPage({});
});

test("every read that counts engine errors fails with the list, so no figure is drawn without it", async () => {
  // The default pause applies inside the loaders; each client fails both tries.
  const run = { ...RUN_ROW, audit_run_id: RUN };
  const catalog = await loadHistoryCatalog(listClient([TIMEOUT, TIMEOUT]).client as never);
  assert.deepEqual(catalog, { phase: "error", message: ENGINE_ERROR_LIST_FAILED });
  const api = await loadApiRunCatalog(listClient([TIMEOUT, TIMEOUT]).client as never);
  assert.deepEqual(api, { phase: "error", message: ENGINE_ERROR_LIST_FAILED });
  const apiRun = await loadApiRunSnapshot(listClient([TIMEOUT, TIMEOUT]).client as never, run as never);
  assert.deepEqual(apiRun, { phase: "error", message: ENGINE_ERROR_LIST_FAILED });
  const failing = fakeClient({ canvas_ai_current_run: [RUN_ROW], canvas_ai_simulations: CALLS as unknown as Row[], canvas_ai_probes: [], canvas_ai_citations: [] });
  const from = failing.client.from;
  failing.client.from = (view: string) =>
    view === ENGINE_ERROR_VIEW ? ({ select: () => ({ order: () => ({ range: () => Promise.resolve(TIMEOUT) }) }) } as never) : from(view);
  const current = await loadAiSearchRead(failing.client as unknown as AiReadClient);
  assert.equal(current.phase, "error");
  assert.ok(current.phase === "error" && isEngineErrorListFailure(current.message));
  void loadHistorySnapshot;
});
