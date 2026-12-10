// node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/ai-shared-reads.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { callSpan, resetWinBasis, withAnswerReadings, type ReadingsClient } from "../lib/ai-search/answer-readings.ts";
import { loadApiRunSnapshot, readApiRunList, readApiRunRows, storedApiRuns, loadApiRunCatalog } from "../lib/ai-search/api-runs.ts";
import { loadHistoryCatalog, readHistoryRunList, type HistoryReadClient, type HistorySnapshotResult } from "../lib/ai-search/history-queries.ts";
import { aheadOf, createReadLimit, type ReadLimit } from "../lib/ai-search/read-limit.ts";
import { createWindowReadings, stampMs, WINDOW_READ_TTL_MS } from "../lib/ai-search/readings-window.ts";
import { createRunStore, windowReadingSpan } from "../lib/ai-search/run-store.ts";
import type { AiCallRow, AiSearchSnapshot } from "../lib/ai-search/types.ts";

/* Speed 1 (Dec 2026): each AI run is read once per page, the answer readings once per window, the
   run reads no longer wait for the engine-error list, and the open window reads before the previous
   30 days. None of it may move a figure: every test here checks the shared read against the read
   it replaces. */

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// A. One store of loaded runs ------------------------------------------------------------------------

function ready(id: string): HistorySnapshotResult {
  return { phase: "ready", snapshot: { run: { audit_run_id: id } } as AiSearchSnapshot };
}

test("the run store reads each run once, whoever asks, and hands every asker the same result", async () => {
  const asked: Array<[string, boolean]> = [];
  const store = createRunStore((runId, later) => {
    asked.push([runId, later]);
    return Promise.resolve(ready(runId));
  });
  const [pill, roadmap, source] = await Promise.all([store.read("run-1"), store.read("run-1", { later: true }), store.read("run-1")]);
  await store.read("run-2", { later: true });
  assert.deepEqual(asked, [["run-1", false], ["run-2", true]], "run-1 is read once; run-2 is asked as a later read");
  assert.equal(pill, roadmap);
  assert.equal(pill, source);
  assert.equal(await store.read("run-1"), pill, "a later window change gets the loaded run with no new read");
  assert.equal(asked.length, 2);
  assert.equal(store.has("run-1"), true);
  assert.equal(store.has("run-3"), false);
});

test("the run store forgets a failed read and keeps a run outside the review history", async () => {
  let reads = 0;
  const results: HistorySnapshotResult[] = [{ phase: "error", message: "timeout" }, ready("run-1")];
  const store = createRunStore(() => Promise.resolve(results[reads++]));
  assert.deepEqual(await store.read("run-1"), { phase: "error", message: "timeout" });
  assert.equal((await store.read("run-1")).phase, "ready", "the failed read is tried again");
  assert.equal(reads, 2);

  let outside = 0;
  const kept = createRunStore(() => {
    outside += 1;
    return Promise.resolve({ phase: "unavailable", message: "outside the review history" });
  });
  await kept.read("run-9");
  await kept.read("run-9");
  assert.equal(outside, 1);

  const thrown = createRunStore(() => Promise.reject(new Error("network")));
  assert.deepEqual(await thrown.read("run-1"), { phase: "error", message: "network" }, "a thrown read is an error result, never a rejection");
});

// E. The open window first ---------------------------------------------------------------------------

test("a later read waits behind every directly asked read, the engine-error list goes ahead, and a free slot is taken at once", async () => {
  const limit = createReadLimit(1);
  const order: string[] = [];
  const gates: Array<() => void> = [];
  const task = (name: string) => () =>
    new Promise<void>((resolve) => {
      order.push(name);
      gates.push(resolve);
    });
  const all = [
    limit(task("current-1")),
    limit.later(task("previous-1")),
    limit.later(task("previous-2")),
    limit(task("current-2")),
    limit(task("current-3")),
    limit.ahead(task("engine-errors page 2")),
  ];
  await tick();
  assert.deepEqual(order, ["current-1"]);
  for (let step = 0; step < 6; step += 1) {
    gates[step]?.();
    await tick();
  }
  await Promise.all(all);
  assert.deepEqual(order, ["current-1", "engine-errors page 2", "current-2", "current-3", "previous-1", "previous-2"]);
  const plain: ReadLimit = (run) => Promise.resolve(run());
  assert.equal(aheadOf(plain), plain, "a plain limit has no front line");
  assert.equal(aheadOf(limit), limit.ahead);

  const idle = createReadLimit(2);
  const started: string[] = [];
  await idle.later(() => {
    started.push("previous");
    return Promise.resolve();
  });
  assert.deepEqual(started, ["previous"], "with a free slot a later read starts at once");
});

// B. The answer readings, read once per window --------------------------------------------------------

type Reading = { call_id: string; called_at: string; status: string; outcome: string | null; recommended_brand: string | null };

/**
 * public.ai_answer_reading_outcomes as the migration defines it: readings with called_at in [from, to),
 * ordered by called_at then call_id, 1,000 rows a request, with the exact count when asked for.
 */
function readingsDb(readings: Reading[], options: { counts?: boolean; failFrom?: string; shiftCount?: number } = {}) {
  const requests: Array<{ from: string; to: string; offset: number }> = [];
  const micros = (stamp: string) => {
    const [, head, fraction = ""] = /^(.*?)(?:\.(\d+))?\+00:00$/.exec(stamp) as RegExpExecArray;
    return BigInt(Date.parse(`${head}Z`)) * 1000n + BigInt(fraction.padEnd(6, "0"));
  };
  const client: ReadingsClient = {
    rpc(fn, args, rpcOptions) {
      const result = (data: unknown, count?: number) => Promise.resolve({ data, error: null, count: options.counts === false ? undefined : count });
      if (fn === "client_questions_list") return result([{ prompt_key: "q1", question_type: "unbranded_discovery" }]);
      if (fn !== "ai_answer_reading_outcomes") return result([]);
      const from = BigInt(Date.parse(String(args.p_from))) * 1000n;
      const to = BigInt(Date.parse(String(args.p_to))) * 1000n;
      const rows = readings
        .filter((row) => micros(row.called_at) >= from && micros(row.called_at) < to)
        .sort((a, b) => (micros(a.called_at) < micros(b.called_at) ? -1 : micros(a.called_at) > micros(b.called_at) ? 1 : a.call_id.localeCompare(b.call_id)))
        .map((row) => ({ ...row, prompt_key: "q1", question_type: "unbranded_discovery", pick_rule: 1, certainty: "high", call_source: "battery" }));
      const page = (offset: number) => {
        requests.push({ from: String(args.p_from), to: String(args.p_to), offset });
        if (options.failFrom === String(args.p_from)) return Promise.resolve({ data: null, error: { message: "timeout" } });
        return result(rows.slice(offset, offset + 1000), rpcOptions?.count ? rows.length + (options.shiftCount ?? 0) : undefined);
      };
      return Object.assign(page(0).then((value) => value), { range: (start: number) => page(start) }) as never;
    },
  };
  // The unpaged promise above is only for clients without range; drop the request it logged.
  const realRequests = () => requests.filter((_, index) => index % 2 === 1);
  return { client, requests: realRequests };
}

const RUN_A = "aaaaaaaa-0000-4000-8000-000000000001";
const RUN_B = "bbbbbbbb-0000-4000-8000-000000000002";

function calls(runId: string, day: string, count: number): AiCallRow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${runId.slice(0, 1)}-${index}`,
    audit_run_id: runId,
    sim_id: index + 1,
    engine: "chatgpt",
    model: "gpt",
    category: "electric",
    prompt: "Best guitar?",
    prompt_key: "q1",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: "fender_win",
    primary_brand: "Fender",
    // Microsecond stamps: the first call of a run starts mid-millisecond.
    created_at: `${day}T06:${String(Math.floor(index / 60) % 60).padStart(2, "0")}:${String(index % 60).padStart(2, "0")}.123456+00:00`,
  })) as unknown as AiCallRow[];
}

function snapshotOf(runId: string, rows: AiCallRow[]): AiSearchSnapshot {
  return { run: { audit_run_id: runId }, calls: rows, probes: [], citations: [] } as unknown as AiSearchSnapshot;
}

function readingsFor(rows: AiCallRow[], skip = 0): Reading[] {
  return rows.slice(skip).map((row, index) => ({
    call_id: row.id,
    called_at: String(row.created_at),
    status: "read",
    outcome: index % 3 === 0 ? "loss" : "win",
    recommended_brand: index % 3 === 0 ? "Yamaha" : "Fender",
  }));
}

test("one window read gives every run exactly the readings its own read returned", async () => {
  const a = calls(RUN_A, "2026-11-08", 1500);
  const b = calls(RUN_B, "2026-11-10", 1200);
  // A reading outside every run's span (a call of another run), one a microsecond before run B's first
  // call time rounded down, and run B's last reading: the span ends are where a shared read could differ.
  const stray: Reading = { call_id: "b-0", called_at: "2026-11-09T12:00:00.000000+00:00", status: "read", outcome: "loss", recommended_brand: "Stray" };
  const readings = [...readingsFor(a), ...readingsFor(b, 5), stray];
  const snapshots = [snapshotOf(RUN_A, a), snapshotOf(RUN_B, b)];

  resetWinBasis();
  const own = readingsDb(readings);
  const before = await Promise.all(snapshots.map((s) => withAnswerReadings(s, { client: own.client, clientKey: "test", windows: null })));
  const ownRequests = own.requests().length;

  resetWinBasis();
  const shared = readingsDb(readings);
  const windows = createWindowReadings();
  windows.preload(shared.client, "test", windowReadingSpan([{ started_at: "2026-11-08T06:00:00Z", completed_at: "2026-11-10T09:00:00Z", published_at: null }])!);
  const after = await Promise.all(snapshots.map((s) => withAnswerReadings(s, { client: shared.client, clientKey: "test", windows })));

  assert.deepEqual(after, before, "every call, outcome, brand and coverage count is the same");
  assert.equal(before[1].calls.filter((row) => row.outcome === "unread").length, 5, "run B's unread answers stay unread");
  assert.notEqual(before[1].calls[0].primary_brand, "Stray", "a reading timed outside the run's span is not the run's");
  const spans = new Set(shared.requests().map((request) => `${request.from}|${request.to}`));
  assert.equal(spans.size, 1, "one span is asked for: the window's");
  assert.deepEqual(shared.requests().map((request) => request.offset).sort((x, y) => x - y), [0, 1000, 2000], "paged only for the 1,000-row limit");
  assert.ok(ownRequests > shared.requests().length);
});

test("without a row count the window read pages until a short page, with the same result", async () => {
  const a = calls(RUN_A, "2026-11-08", 2100);
  const readings = readingsFor(a);
  resetWinBasis();
  const before = await withAnswerReadings(snapshotOf(RUN_A, a), { client: readingsDb(readings).client, clientKey: "test", windows: null });
  const db = readingsDb(readings, { counts: false });
  const windows = createWindowReadings();
  windows.preload(db.client, "test", { from: "2026-11-07T00:00:00.000Z", to: "2026-11-09T00:00:00.000Z" });
  const after = await withAnswerReadings(snapshotOf(RUN_A, a), { client: db.client, clientKey: "test", windows });
  assert.deepEqual(after, before);
  assert.deepEqual(db.requests().map((request) => request.offset), [0, 1000, 2000]);
});

test("a run the window read does not cover, an old window read, and a failed one each fall back to the run's own read", async () => {
  const a = calls(RUN_A, "2026-11-08", 30);
  const readings = readingsFor(a);
  const span = callSpan(a)!;
  resetWinBasis();
  const expected = await withAnswerReadings(snapshotOf(RUN_A, a), { client: readingsDb(readings).client, clientKey: "test", windows: null });

  // Not covered: the window read ends before the run does.
  const short = readingsDb(readings);
  const uncovered = createWindowReadings();
  uncovered.preload(short.client, "test", { from: "2026-11-07T00:00:00.000Z", to: "2026-11-08T06:00:10.000Z" });
  assert.equal(uncovered.outcomesFor("test", span), null);
  assert.deepEqual(await withAnswerReadings(snapshotOf(RUN_A, a), { client: short.client, clientKey: "test", windows: uncovered }), expected);
  assert.equal(short.requests().filter((request) => request.from === span.from).length, 1, "the run read its own span");

  // Another client's window read is never used.
  assert.equal(uncovered.outcomesFor("other-client", { from: "2026-11-07T12:00:00.000Z", to: "2026-11-07T13:00:00.000Z" }), null);

  // Old: a run read after the window read's time is up asks again, so new readings show.
  let now = 1_000_000;
  const aged = createWindowReadings(() => now);
  const old = readingsDb(readings);
  aged.preload(old.client, "test", { from: "2026-11-07T00:00:00.000Z", to: "2026-11-09T00:00:00.000Z" });
  assert.notEqual(aged.outcomesFor("test", span), null);
  now += WINDOW_READ_TTL_MS;
  assert.equal(aged.outcomesFor("test", span), null);

  // Failed: the window read's error is not the run's.
  const broken = readingsDb(readings, { failFrom: "2026-11-07T00:00:00.000Z" });
  const failed = createWindowReadings();
  failed.preload(broken.client, "test", { from: "2026-11-07T00:00:00.000Z", to: "2026-11-09T00:00:00.000Z" });
  assert.deepEqual(await withAnswerReadings(snapshotOf(RUN_A, a), { client: broken.client, clientKey: "test", windows: failed }), expected);

  // Pages that do not add up to the count (a reading written mid-read): the run reads its own span.
  const big = calls(RUN_A, "2026-11-08", 1100);
  const moving = readingsDb(readingsFor(big), { shiftCount: 1 });
  const shifted = createWindowReadings();
  shifted.preload(moving.client, "test", { from: "2026-11-07T00:00:00.000Z", to: "2026-11-09T00:00:00.000Z" });
  resetWinBasis();
  const own = await withAnswerReadings(snapshotOf(RUN_A, big), { client: readingsDb(readingsFor(big)).client, clientKey: "test", windows: null });
  assert.deepEqual(await withAnswerReadings(snapshotOf(RUN_A, big), { client: moving.client, clientKey: "test", windows: shifted }), own);
});

test("a window read already covering a span is not read again", async () => {
  const db = readingsDb([]);
  const windows = createWindowReadings();
  windows.preload(db.client, "test", { from: "2026-11-01T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" });
  windows.preload(db.client, "test", { from: "2026-11-05T00:00:00.000Z", to: "2026-11-20T00:00:00.000Z" });
  await tick();
  assert.equal(db.requests().length, 1);
});

test("database timestamps round down to the millisecond; the window span pads a day each side", () => {
  assert.equal(stampMs("2026-11-08T06:00:00.123456+00:00"), Date.parse("2026-11-08T06:00:00.123Z"));
  assert.equal(stampMs("2026-11-08T06:00:00.999999+00:00"), Date.parse("2026-11-08T06:00:00.999Z"));
  assert.equal(stampMs("2026-11-08T06:00:00+00:00"), Date.parse("2026-11-08T06:00:00.000Z"));
  assert.equal(stampMs("2026-11-08 06:00:00.5+00"), Date.parse("2026-11-08T06:00:00.500Z"));
  assert.equal(stampMs("2026-11-08T01:00:00.1-0500"), Date.parse("2026-11-08T06:00:00.100Z"));
  assert.equal(stampMs("2026-11-08T06:00:00.25Z"), Date.parse("2026-11-08T06:00:00.250Z"));
  assert.ok(Number.isNaN(stampMs(null)));
  assert.ok(Number.isNaN(stampMs("yesterday")));

  assert.equal(windowReadingSpan([]), null);
  assert.deepEqual(
    windowReadingSpan([
      { started_at: "2026-11-08T06:00:00Z", completed_at: "2026-11-08T09:00:00Z", published_at: "2026-11-08T10:00:00Z" },
      { started_at: null, completed_at: "2026-11-20T09:00:00Z", published_at: null },
    ]),
    { from: "2026-11-07T06:00:00.000Z", to: "2026-11-21T09:00:00.000Z" },
  );
  assert.deepEqual(
    windowReadingSpan([{ started_at: "2026-11-08T06:00:00Z", completed_at: "2026-11-08T09:00:00Z", published_at: null }], { from: "2026-11-01", to: "2026-11-30" }),
    { from: "2026-10-31T00:00:00.000Z", to: "2026-12-02T00:00:00.000Z" },
    "the window's own days are covered, for the API runs dated in it",
  );
});

// C. Run reads do not wait for the engine-error list ---------------------------------------------------

type Row = Record<string, unknown>;

/** Views by name; `canvas_ai_error_calls` answers only when `release` is called. */
function viewsClient(tables: Record<string, Row[]>) {
  const reads: string[] = [];
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const builder = (view: string, filters: Array<(row: Row) => boolean>): unknown => {
    const rows = () => (tables[view] ?? []).filter((row) => filters.every((keep) => keep(row)));
    const answer = () => {
      reads.push(view);
      const result = { data: rows(), error: null };
      return view === "canvas_ai_error_calls" ? held.then(() => result) : Promise.resolve(result);
    };
    return {
      eq: (column: string, value: unknown) => builder(view, [...filters, (row) => row[column] === value]),
      gt: () => builder(view, filters),
      gte: () => builder(view, filters),
      or: () => builder(view, filters),
      order: () => builder(view, filters),
      limit: () => answer(),
      range: () => answer(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => answer().then(resolve, reject),
    };
  };
  const client = { from: (view: string) => ({ select: () => builder(view, []) }) } as unknown as HistoryReadClient;
  return { client, reads, release: () => release() };
}

const HISTORY_RUN = { audit_run_id: RUN_A, run_state: "completed", answered_calls: 10, error_calls: 0, attempted_calls: 10, completed_at: "2026-11-08T09:00:00Z" };

test("the stored run list arrives before the engine-error list; the catalog still counts the errors", async () => {
  const db = viewsClient({
    canvas_ai_run_history: [HISTORY_RUN],
    canvas_ai_error_calls: [{ id: "c1", audit_run_id: RUN_A, sim_id: 1, pattern_key: "empty_answer", label: null }],
  });
  const limit = createReadLimit(4);
  const stored = readHistoryRunList(db.client, limit);
  let catalog: Awaited<ReturnType<typeof loadHistoryCatalog>> | null = null;
  void loadHistoryCatalog(db.client, limit, stored).then((result) => (catalog = result));
  const early = await stored;
  await tick();
  assert.equal(early[0].answered_calls, 10, "the stored list is the rows as stored");
  assert.equal(catalog, null, "the catalog waits for the engine-error list");
  db.release();
  await tick();
  await tick();
  assert.deepEqual(catalog, { phase: "ready", runs: [{ ...HISTORY_RUN, answered_calls: 9, error_calls: 1 }] });
  assert.equal(db.reads.filter((view) => view === "canvas_ai_run_history").length, 1, "the list is read once");

  const alone = viewsClient({ canvas_ai_run_history: [HISTORY_RUN], canvas_ai_error_calls: [] });
  alone.release();
  assert.deepEqual(await loadHistoryCatalog(alone.client, createReadLimit(4)), { phase: "ready", runs: [HISTORY_RUN] }, "without a stored list it reads its own");

  const failing = Promise.reject(new Error("permission denied"));
  failing.catch(() => {});
  assert.deepEqual(await loadHistoryCatalog(alone.client, createReadLimit(4), failing), { phase: "error", message: "permission denied" });
});

const API_RUN = {
  audit_run_id: RUN_B,
  run_state: "completed",
  question_set_match: true,
  counted: true,
  answered_calls: 2,
  error_calls: 0,
  attempted_calls: 2,
  completed_at: "2026-11-10T09:00:00Z",
  repeats: 1,
};

function apiTables(): Record<string, Row[]> {
  const call = (sim: number) => ({
    id: `api-${sim}`,
    audit_run_id: RUN_B,
    sim_id: sim,
    engine: "openai_api",
    model: "gpt",
    category: "electric",
    prompt: "Best guitar?",
    prompt_key: "q1",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: "fender_win",
    primary_brand: "Fender",
    repeat_no: 1,
    created_at: `2026-11-10T06:00:0${sim}.000000+00:00`,
  });
  return {
    canvas_ai_api_runs: [API_RUN],
    canvas_ai_api_calls: [call(1), call(2)],
    canvas_ai_api_probes: [],
    canvas_ai_api_citations: [{ audit_run_id: RUN_B, sim_id: 1, position: 1, url: "https://example.com/a", domain: "example.com" }],
    canvas_ai_error_calls: [{ id: "api-2", audit_run_id: RUN_B, sim_id: 2, pattern_key: "empty_answer", label: null }],
  };
}

test("an API run's rows read before the engine-error list give the same snapshot as reading them after", async () => {
  const late = viewsClient(apiTables());
  late.release();
  const lateCatalog = await loadApiRunCatalog(late.client);
  assert.equal(lateCatalog.phase, "ready");
  const lateRun = lateCatalog.phase === "ready" ? lateCatalog.runs[0] : (null as never);
  const expected = await loadApiRunSnapshot(late.client, lateRun, { withAnswers: false });

  const early = viewsClient(apiTables());
  const list = readApiRunList(early.client);
  const catalogRead = loadApiRunCatalog(early.client, list);
  const rows = readApiRunRows(early.client, storedApiRuns(await list)[0].audit_run_id, { withAnswers: false });
  const loaded = await rows;
  assert.equal(loaded.calls.rows.length, 2, "the rows are in while the engine-error list is still out");
  assert.equal(early.reads.filter((view) => view === "canvas_ai_api_calls").length, 1);
  early.release();
  const catalog = await catalogRead;
  assert.deepEqual(catalog, lateCatalog);
  const run = catalog.phase === "ready" ? catalog.runs[0] : (null as never);
  assert.equal(run.answered_calls, 1, "the run list counts the engine error");
  const snapshot = await loadApiRunSnapshot(early.client, run, { withAnswers: false }, rows);
  assert.deepEqual(snapshot, expected);
  assert.equal(early.reads.filter((view) => view === "canvas_ai_api_calls").length, 1, "the rows are not read again");
});
