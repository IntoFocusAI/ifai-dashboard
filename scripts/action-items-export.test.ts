// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/action-items-export.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { displayedAiRead } from "../lib/ai-search/displayed-read.ts";
import { engineGroupRead } from "../lib/ai-search/engine-group-read.ts";
import { aiSearchStale } from "../lib/ai-search/stale.ts";
import { TRUSTED_COLLECTOR_VERSION, type HistoryRunSummary } from "../lib/ai-search/history-eligibility.ts";
import type { AiCallRow, AiCitationRow, AiSearchRead, AiSearchSnapshot } from "../lib/ai-search/types.ts";
import type { ApiRunSummary } from "../lib/ai-search/api-runs.ts";
import type { HistoryReadOptions } from "../lib/ai-search/history-queries.ts";
import { parseAiSelectionScope } from "../lib/ai-search/selection.ts";
import { loadAiSelection } from "../lib/ai-search/selection-load.ts";
import {
  actionItemsExportSource,
  apiRunsToPrefetch,
  loadActionItemsPlan,
  RUN_READ,
  runsToPrefetch,
  SERVER_READ_CONCURRENCY,
  type ActionItemsReads,
} from "../lib/export/action-items-export.ts";
import { AI_EXPORT_TABLE_IDS, loadAiTableSource } from "../lib/export/ai-export.ts";
import { promptRows, PROMPTS_HEADER } from "../lib/export/prompts-export.ts";
import { parseShownRequest, shownCsv } from "../lib/export/shown.ts";
import { EXPORT_TABLE_IDS, isExportTable } from "../lib/export/tables.ts";
import { BRAND_FOCUS } from "../lib/fender-canvas/roadmap-focus.ts";
import {
  assembleRoadmapPlan,
  FIX_LIST_HEADER,
  fixListCells,
  focusWindowsReady,
  priorRunIds,
  sourceRunsRead,
} from "../lib/fender-canvas/roadmap-plan-read.ts";
import { focusWindowRuns } from "../lib/fender-canvas/roadmap-window.ts";

const root = new URL("..", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

const DAYS: Record<string, string> = { r1: "2026-10-20", r2: "2026-10-27", r3: "2026-11-03" };

function summary(id: string): HistoryRunSummary {
  return {
    audit_run_id: id,
    run_kind: "ai_simulation",
    run_state: "completed",
    collector_version: TRUSTED_COLLECTOR_VERSION,
    prompt_set_hash: "hash",
    expected_calls: 10,
    attempted_calls: 10,
    answered_calls: 10,
    error_calls: 0,
    is_published: true,
    published_at: `${DAYS[id]}T12:00:00Z`,
    completed_at: `${DAYS[id]}T11:00:00Z`,
  };
}

function call(runId: string, i: number): AiCallRow {
  return {
    id: `${runId}-c${i}`,
    audit_run_id: runId,
    sim_id: i,
    engine: "chatgpt",
    model: null,
    category: i % 2 ? "acoustics" : "electric",
    prompt: `Which guitar should I buy ${i}?`,
    prompt_key: `q${i}`,
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: i < 4 ? "fender_win" : "competitor_win",
    primary_brand: i < 4 ? "Fender" : "Gibson",
    material_hallucination: null,
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: null,
  };
}

/** Ten shopping answers; `cited` of them cite guitarworld.com, the rest a shop. */
function snapshot(id: string, cited: number): AiSearchSnapshot {
  const calls = Array.from({ length: 10 }, (_, i) => call(id, i + 1));
  const citations: AiCitationRow[] = calls.map((c, i) => {
    const url = i < cited ? `https://www.guitarworld.com/guide-${i % 3}` : `https://example-shop.test/p${i}`;
    return {
      audit_run_id: id,
      sim_id: c.sim_id,
      simulation_id: c.id,
      prompt_key: c.prompt_key,
      prompt_kind: "commercial",
      category: c.category,
      engine: "chatgpt",
      position: 1,
      url,
      domain: new URL(url).hostname,
      title: null,
    };
  });
  return { run: summary(id) as unknown as AiSearchSnapshot["run"], calls, probes: [], citations };
}

const SNAPSHOTS: Record<string, AiSearchSnapshot> = { r1: snapshot("r1", 2), r2: snapshot("r2", 0), r3: snapshot("r3", 3) };
const PUBLISHED: AiSearchRead = { phase: "ready", snapshot: SNAPSHOTS.r3! };
const BATTERY = [SNAPSHOTS.r1!, SNAPSHOTS.r2!, SNAPSHOTS.r3!];
/** The date-pill window (last 30 days ending Nov 3): the three runs pooled, no API views. */
const WINDOW: AiSearchRead = engineGroupRead(
  displayedAiRead({ kind: "month" }, { phase: "idle" }, { phase: "ready", snapshots: BATTERY }, PUBLISHED),
  { phase: "missing" },
  "all",
);
const STOCK = { phase: "ready" as const, rows: [{} as never, {} as never], populationCount: 8 };
const FINDABILITY = { phase: "error" as const, message: "fixture" };

const READS: ActionItemsReads = {
  retail: async () => ({ phase: "error" }),
  bundle: async () => null,
  findability: async () => FINDABILITY,
  stock: async () => STOCK,
  published: async () => PUBLISHED,
  window: async () => ({ phase: "ready", read: WINDOW, battery: BATTERY, mode: { kind: "month" } }),
  historyCatalog: async () => ({ phase: "ready", runs: Object.keys(DAYS).map(summary) }),
  apiCatalog: async () => ({ phase: "off" }),
  run: async (id) => ({ phase: "ready", snapshot: SNAPSHOTS[id]! }),
  apiRun: async () => ({ phase: "missing" }),
};

/**
 * The browser's steps with the same fixtures: useSummaryAiRead (the date-pill window; no API
 * views, so the switch reads missing), useSourceRuns from the newest run in the window,
 * useFocusWindows, then useRoadmapPlan.
 */
function browserRows(today: Date): string[][] {
  const missing = { phase: "missing" as const };
  const ai = WINDOW;
  const runs = Object.keys(DAYS).map(summary);
  const ids = priorRunIds(runs, "r3");
  const prior = ids.map((id) => engineGroupRead({ phase: "ready", snapshot: SNAPSHOTS[id]! }, missing, "all"));
  const newest = engineGroupRead(PUBLISHED, missing, "all");
  const sources = sourceRunsRead({ current: newest, ids, live: true, catalogFailed: false, prior });
  const window = focusWindowRuns(runs, "2026-11-03");
  const pick = (list: HistoryRunSummary[]) => list.map((run) => SNAPSHOTS[run.audit_run_id]!);
  const split = { current: pick(window.current), previous: pick(window.previous) };
  const none = { phase: "ready" as const, snapshots: [] };
  const windows = focusWindowsReady(split, missing, none, none);
  const plan = assembleRoadmapPlan({
    retail: { phase: "error" },
    bundle: null,
    findability: FINDABILITY,
    ai,
    aiStale: aiSearchStale(SNAPSHOTS.r3!.run),
    stock: STOCK,
    sources,
    windows,
    focus: BRAND_FOCUS,
  }).plan;
  return plan.map((item) => [item.id, ...fixListCells(item, today)]);
}

test("the fix-list download holds the rows the Action Items table shows, in its order", async () => {
  const today = new Date("2026-11-11T12:00:00Z");
  const plan = await loadActionItemsPlan(READS, BRAND_FOCUS);
  const server = actionItemsExportSource(plan, today, "Nov 11, 2026", BRAND_FOCUS);
  const browser = browserRows(today);
  assert.ok(browser.length >= 7, "five findings, the stock signal, and the source action");
  assert.deepEqual(
    server.rows.map((row) => [row.key, ...row.cells]),
    browser,
  );
  assert.deepEqual(server.header, [...FIX_LIST_HEADER]);
  assert.ok(server.rows.some((row) => row.key.startsWith("source:") || row.cells[6]!.includes("guitarworld.com")));
  assert.equal(server.population, `5 current findings, then ${server.rows.length - 5} actions`);
});

test("the Action Items hooks build the plan with the shared functions", () => {
  const data = read("components/v3/live/RoadmapPlanData.ts");
  assert.match(data, /assembleRoadmapPlan\(\{ retail, bundle, findability, ai, aiStale, stock, sources, windows, focus \}\)/);
  assert.match(data, /sourceRunsRead\(/);
  assert.match(data, /pairedApiRuns\(/);
  assert.match(data, /useSourceRuns\(useRunWithApi\(useNewestWindowRun\(\)\)\)/);
  assert.match(read("components/v3/live/useFocusWindows.ts"), /focusWindowsReady\(split, pending, currentApi, previousApi\)/);
  assert.match(read("components/v3/live/useFocusWindows.ts"), /focusWindowApiRuns\(/);
  assert.match(read("components/v3/live/ai-search/useApiEngineLoad.ts"), /engineGroupRead\(displayed, windowApi, choice\)/);
  assert.match(read("components/v3/live/ActionItemsFixTable.tsx"), /exportScope=\{exportScope\}/);
  assert.match(read("components/v3/live/ActionItemsFixTable.tsx"), /FIX_TABLE_ID = "action-items-fixes"/);
});

test("Action Items, prompts, and Findability listings have a server CSV", () => {
  for (const id of ["action-items-fixes", "prompts", "findability-listings"]) {
    assert.ok((EXPORT_TABLE_IDS as readonly string[]).includes(id), id);
    assert.ok(isExportTable(id), id);
  }
  const loaders = read("lib/export/load-table.ts");
  assert.match(loaders, /"findability-listings": loadFindabilitySource/);
  assert.match(loaders, /"action-items-fixes": loadActionItemsSource/);
  assert.match(loaders, /"prompts": loadPromptsSource/);
});

test("the prompt download lists asked prompts, then removed ones, with the screen's search", () => {
  const prompt = (key: string, active: boolean, kind = "commercial") => ({
    prompt_key: key,
    prompt_text: `Best ${key} guitar?`,
    category: "electric",
    question_type: kind === "probe" ? "product_fact" : "unbranded_discovery",
    prompt_kind: kind,
    active,
    created_at: null,
    updated_at: null,
  });
  const rows = promptRows([prompt("a1", true), prompt("old", false), prompt("p2", true, "probe")]);
  assert.deepEqual(rows.map((row) => row.key), ["a1", "p2", "old"]);
  assert.deepEqual(rows[1]!.cells, ["p2", "electric", "Product fact", "Fact check", "Best p2 guitar?", "Asked"]);
  assert.equal(rows[2]!.cells[5], "Removed");
  const csv = shownCsv(
    {
      table: "prompts",
      header: [...PROMPTS_HEADER],
      rows,
      filter: null,
      sort: "List order.",
      population: "2 prompts asked each run, 1 removed",
      asOf: "Nov 11, 2026",
    },
    { keys: ["p2"], search: "p2", sort: null, filter: null, scope: null },
    null,
  );
  const lines = csv.trim().split(/\r?\n/);
  assert.match(lines[0]!, /^Filter,/);
  assert.match(lines[3]!, /1 of 3 rows/);
  assert.match(lines[5]!, /^p2,electric,Product fact,Fact check,/);
});

test("N of M rows shows on every table, searching or not (decided 11 Nov 2026)", () => {
  const toolbar = read("components/v3/live/TableToolbar.tsx");
  assert.doesNotMatch(toolbar, /query\.trim\(\) \? \(\s*<span className="table-toolbar-count"/);
  assert.match(toolbar, /<span className="table-toolbar-count" data-table-search-count=\{controls\.matched\}>/);
});

test("the fix-list download reads the focus windows beside the date-pill window, and each run once", async () => {
  const today = new Date("2026-11-11T12:00:00Z");
  const runCalls: string[] = [];
  let runAsked: () => void = () => {};
  const asked = new Promise<void>((resolve) => (runAsked = resolve));
  const reads: ActionItemsReads = {
    ...READS,
    // The window answers only once a focus-window run has been asked for. A loader that waits
    // for the window before starting the focus windows never finishes, and the timeout fails it.
    window: async () => {
      await asked;
      return READS.window();
    },
    run: async (id) => {
      runCalls.push(id);
      runAsked();
      return READS.run(id);
    },
  };
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("waited on the window")), 2000).unref());
  const plan = await Promise.race([loadActionItemsPlan(reads, BRAND_FOCUS), timeout]);
  const server = actionItemsExportSource(plan, today, "Nov 11, 2026", BRAND_FOCUS);
  assert.deepEqual(
    server.rows.map((row) => [row.key, ...row.cells]),
    browserRows(today),
  );
  assert.ok(runCalls.length > 0);
  assert.equal(runCalls.length, new Set(runCalls).size, `each run read once: ${runCalls.join(", ")}`);
});

test("the fix-list download reads runs without answer text, through the window's shared reads", () => {
  assert.deepEqual(RUN_READ, { withAnswers: false });
  const source = read("lib/export/action-items-export.ts");
  assert.match(source, /loadHistorySnapshot\(history, runId, \{ \.\.\.RUN_READ, limit: runLimit, \.\.\.options \}\)/);
  assert.match(source, /loadApiRunSnapshot\(history, summary, \{ \.\.\.RUN_READ, limit: apiLimit \}\)/);
  assert.match(source, /run: \(runId, options\) => run\(\{ runId, options \}\)/);
  // Each download has its own queues, so one download never waits on another's reads.
  assert.match(source, /const runLimit = createReadLimit\(SERVER_READ_CONCURRENCY\);/);
  assert.equal(SERVER_READ_CONCURRENCY, 8);
  assert.match(source, /runsToPrefetch\(catalog\.runs, row, scope\)\) void run\(\{ runId, options: \{\} \}\)/);
});

test("the runs started early are the window's and both focus windows', without the published run", () => {
  const runs = Object.keys(DAYS).map(summary);
  const month = { mode: { kind: "month" as const }, windowEnd: null, engines: "all" as const, enginesReady: true };
  const published = { audit_run_id: "r3", published_at: `${DAYS.r3}T12:00:00Z`, completed_at: `${DAYS.r3}T11:00:00Z` };
  // Every run the plan reads besides the published one, so none waits for the full published read.
  assert.deepEqual(runsToPrefetch(runs, published, month).sort(), ["r1", "r2"]);
  // A single run on the pill is read too, unless it is the published run.
  assert.deepEqual(runsToPrefetch(runs, published, { ...month, mode: { kind: "run", runId: "r1" } }).sort(), ["r1", "r2"]);
  assert.deepEqual(runsToPrefetch(runs, published, { ...month, mode: { kind: "run", runId: "r3" } }).sort(), ["r1", "r2"]);
  // An older window end names only the runs up to it.
  assert.deepEqual(runsToPrefetch(runs, published, { ...month, windowEnd: "2026-10-21" }).includes("r1"), true);
  // No day on the published row: nothing is guessed.
  assert.deepEqual(runsToPrefetch(runs, { ...published, published_at: null, completed_at: null }, month), []);
  // The run with the fewest calls goes first: the first read waits alone while it learns whether
  // the run-rows function answers.
  const sized = runs.map((run) => (run.audit_run_id === "r2" ? { ...run, expected_calls: 3, attempted_calls: 3, answered_calls: 3 } : run));
  assert.deepEqual(runsToPrefetch(sized, published, month).sort(), ["r1", "r2"]);
  assert.equal(runsToPrefetch(sized, published, month)[0], "r2");
});

test("the API runs started early cover both focus windows and the window", () => {
  const api = (id: string, day: string): ApiRunSummary =>
    ({
      ...summary("r1"),
      audit_run_id: id,
      run_kind: "ai_api_simulation",
      is_published: false,
      published_at: null,
      completed_at: `${day}T11:00:00Z`,
      started_at: `${day}T10:00:00Z`,
    }) as unknown as ApiRunSummary;
  const catalog = [api("a-now", "2026-11-01"), api("a-before", "2026-09-20"), api("a-old", "2026-06-01")];
  const month = { mode: { kind: "month" as const }, windowEnd: null, engines: "all" as const, enginesReady: true };
  const published = { published_at: "2026-11-03T12:00:00Z", completed_at: null };
  const ids = apiRunsToPrefetch(catalog, published, month).map((run) => run.audit_run_id);
  for (const id of ids) assert.ok(["a-now", "a-before"].includes(id), id);
  assert.ok(!ids.includes("a-old"));
  assert.deepEqual(apiRunsToPrefetch(catalog, { published_at: null, completed_at: null }, month), []);
});

test("the date-pill selection reads through shared reads when a caller passes them", async () => {
  const runAsks: Array<[string, HistoryReadOptions]> = [];
  const loaded = await loadAiSelection(
    {} as never, // any read straight to the database would throw
    { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: false },
    { citations: true },
    {
      published: async () => PUBLISHED,
      catalog: async () => ({ phase: "ready", runs: Object.keys(DAYS).map(summary) }),
      run: async (id, options) => {
        runAsks.push([id, options]);
        return { phase: "ready", snapshot: SNAPSHOTS[id]! };
      },
    },
  );
  assert.ok(loaded.ok, loaded.ok ? "" : loaded.message);
  assert.deepEqual(
    loaded.selection.battery.map((snapshot) => snapshot.run.audit_run_id),
    ["r1", "r2", "r3"],
  );
  assert.deepEqual(runAsks.map(([id]) => id).sort(), ["r1", "r2", "r3"]);
  assert.ok(runAsks.every(([, options]) => options.withAnswers === false && options.withCitations === true));
});

test("an AI Search download with no selection says so without reading the database", async () => {
  const shown = parseShownRequest({ keys: null });
  assert.equal(shown.scope, null);
  for (const table of AI_EXPORT_TABLE_IDS) {
    const result = await loadAiTableSource(table, shown.scope);
    assert.equal(result.ok, false, table);
    assert.match(result.ok ? "" : result.message, /needs the AI Search selection on screen/, table);
  }
});

test("every AI Search Download CSV sends the date pill's selection, or is hidden", () => {
  assert.match(read("components/v3/live/TableToolbar.tsx"), /const exportable = isExportTable\(tableId\) && exportScope !== null;/);
  assert.match(
    read("components/v3/live/ai-search/useAiExport.ts"),
    /const ai: AiSelectionScope = \{ mode, windowEnd, engines, enginesReady \};/,
  );
  for (const file of [
    "RunSummaryPanel",
    "SimulationsExplorer",
    "FactCheckTable",
    "CatalogCoverageTable",
    "HistoryTrendTable",
    "HistoryPointDetail",
    "CitationEcosystemPanel",
    "CategoryBattlecardsPanel",
    "CompetitorWinsPanel",
    "EngineComparisonPanel",
    "EngineCategoryGrid",
  ]) {
    assert.match(read(`components/v3/live/ai-search/${file}.tsx`), /const exportScope = useAiExportScope\(/, file);
  }
  // What the hook sends parses back to the same selection on the server.
  const ai = {
    mode: { kind: "range", from: "2026-10-01", to: "2026-10-31" },
    windowEnd: "2026-11-27",
    engines: "api",
    enginesReady: true,
  };
  assert.deepEqual(parseAiSelectionScope(JSON.parse(JSON.stringify(ai))), ai);
});
