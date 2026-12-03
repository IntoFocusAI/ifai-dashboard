// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/priorities-store.test.ts
// The saved Priorities list (DRAFT): when the screen and the CSV show it, when they read live, and
// that the saved list ranks exactly as the live plan on the same reads.
import assert from "node:assert/strict";
import { test } from "node:test";
import { displayedAiRead } from "../lib/ai-search/displayed-read.ts";
import { engineGroupRead } from "../lib/ai-search/engine-group-read.ts";
import { TRUSTED_COLLECTOR_VERSION, type HistoryRunSummary } from "../lib/ai-search/history-eligibility.ts";
import type { AiCallRow, AiCitationRow, AiSearchRead, AiSearchSnapshot } from "../lib/ai-search/types.ts";
import { actionItemsPlanForDownload, loadActionItemsInputs, type ActionItemsReads } from "../lib/export/action-items-export.ts";
import { EMPTY_METRICS_ROW } from "../lib/fender-canvas/canvas-reads.ts";
import { PLAN_PENDING } from "../lib/fender-canvas/plan-settled.ts";
import { BRAND_FOCUS } from "../lib/fender-canvas/roadmap-focus.ts";
import { assembleRoadmapPlan, fixListCells, type RoadmapPlanRead } from "../lib/fender-canvas/roadmap-plan-read.ts";
import type { CanvasBundle } from "../lib/fender-canvas/types.ts";
import { aiInputsOf, packAiInputs, planSignature, unpackAiInputs, unsaveableReason } from "../lib/priorities/ai-inputs.ts";
import {
  chooseRoadmapPlan,
  loadStoredPriorities,
  parseStoredRow,
  priorityFocusKey,
  PRIORITIES_STORE_VERSION,
  prioritiesStoreEnabled,
  storedPlanRead,
  usableStoredPlan,
  type PlanSelection,
  type PrioritiesReadClient,
  type StoredPriorities,
  type StoredPrioritiesRead,
} from "../lib/priorities/store.ts";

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
const WINDOW: AiSearchRead = engineGroupRead(
  displayedAiRead({ kind: "month" }, { phase: "idle" }, { phase: "ready", snapshots: BATTERY }, PUBLISHED),
  { phase: "missing" },
  "all",
);

const BUNDLE = {
  m: { ...EMPTY_METRICS_ROW },
  cats: [],
  engines: [],
  sov: [],
  divisions: [],
  missing: [],
  fresh: [],
  specPages: null,
  listingContent: null,
} as unknown as CanvasBundle;

function reads(stockRows: number): ActionItemsReads {
  return {
    retail: async () => ({ phase: "error" }),
    bundle: async () => BUNDLE,
    findability: async () => ({ phase: "error", message: "fixture" }),
    stock: async () => ({ phase: "ready", rows: Array.from({ length: stockRows }, () => ({}) as never), populationCount: 8 }),
    published: async () => PUBLISHED,
    window: async () => ({ phase: "ready", read: WINDOW, battery: BATTERY, mode: { kind: "month" } }),
    historyCatalog: async () => ({ phase: "ready", runs: Object.keys(DAYS).map(summary) }),
    apiCatalog: async () => ({ phase: "off" }),
    run: async (id) => ({ phase: "ready", snapshot: SNAPSHOTS[id]! }),
    apiRun: async () => ({ phase: "missing" }),
  };
}

const TODAY = new Date("2026-11-05T12:00:00Z");
const cells = (read: Pick<RoadmapPlanRead, "plan">) => read.plan.map((item) => fixListCells(item, TODAY));

/** The row as PostgREST hands it back: the plan through JSON, as jsonb stores it. */
function savedRow(read: RoadmapPlanRead, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    client_key: "fender",
    store_version: PRIORITIES_STORE_VERSION,
    focus_key: "brand",
    plan: JSON.parse(JSON.stringify(storedPlanRead(read))),
    source_run_id: "r3",
    built_at: "2026-11-05T11:00:00Z",
    ai_built_at: "2026-11-05T10:00:00Z",
    ...extra,
  };
}

function fakeClient(result: { data: unknown; error: { code?: string; message?: string } | null }): PrioritiesReadClient {
  return { schema: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => result }) }) }) }) };
}

const PUBLISHED_ROW = async () => ({ audit_run_id: "r3", published_at: "2026-11-03T12:00:00Z", completed_at: null });

const DEFAULT_SELECTION: PlanSelection = { mode: { kind: "month" }, windowEnd: null, engines: "all", source: "live", focusKey: "brand" };

test("the saved list ranks exactly as the live plan on the same reads (full save)", async () => {
  const inputs = await loadActionItemsInputs(reads(2), BRAND_FOCUS);
  assert.equal(unsaveableReason(inputs), null);
  const live = assembleRoadmapPlan(inputs);
  assert.ok(live.plan.length > 0, "the fixture builds a plan");
  const saved = parseStoredRow(savedRow(live));
  assert.ok(saved);
  assert.deepEqual(
    saved.read.plan.map((item) => [item.id, item.rank]),
    live.plan.map((item) => [item.id, item.rank]),
  );
  assert.deepEqual(cells(saved.read), cells(live));
  assert.equal(planSignature(saved.read), planSignature(live));
});

test("the hourly list rebuild from saved AI inputs ranks as the live plan with the new retail and stock reads", async () => {
  const atPublish = await loadActionItemsInputs(reads(2), BRAND_FOCUS);
  const restored = unpackAiInputs(packAiInputs(aiInputsOf(atPublish)));
  assert.ok(restored, "the AI inputs survive the gzip round trip");
  // An hour later the stock read has changed; the AI reads have not.
  const later = await loadActionItemsInputs(reads(5), BRAND_FOCUS);
  const live = assembleRoadmapPlan(later);
  const rebuilt = assembleRoadmapPlan({ ...later, ...restored });
  assert.deepEqual(cells(rebuilt), cells(live));
  assert.equal(planSignature(rebuilt), planSignature(live));
});

test("packed AI inputs of another version, or not packed at all, read as none", () => {
  assert.equal(unpackAiInputs(null), null);
  assert.equal(unpackAiInputs("not gzip"), null);
});

test("a list is not saved while a read is loading or the AI window failed", async () => {
  const inputs = await loadActionItemsInputs(reads(2), BRAND_FOCUS);
  assert.match(unsaveableReason({ ...inputs, windows: { phase: "loading" } }) ?? "", /30-day windows/);
  assert.match(unsaveableReason({ ...inputs, bundle: null }) ?? "", /canvas metrics/);
  assert.match(unsaveableReason({ ...inputs, ai: { phase: "error", message: "x" } }) ?? "", /AI window read error/);
});

test("the saved read: missing table, other version, older run, and a fitting row", async () => {
  const live = assembleRoadmapPlan(await loadActionItemsInputs(reads(2), BRAND_FOCUS));
  const missing = await loadStoredPriorities(
    fakeClient({ data: null, error: { code: "PGRST205", message: "Could not find the table" } }),
    "fender",
    PUBLISHED_ROW,
  );
  assert.equal(missing.phase, "missing");
  const none = await loadStoredPriorities(fakeClient({ data: null, error: null }), "fender", PUBLISHED_ROW);
  assert.equal(none.phase, "none");
  const old = await loadStoredPriorities(fakeClient({ data: savedRow(live, { store_version: 0 }), error: null }), "fender", PUBLISHED_ROW);
  assert.equal(old.phase, "none");
  const stale = await loadStoredPriorities(fakeClient({ data: savedRow(live, { source_run_id: "r2" }), error: null }), "fender", PUBLISHED_ROW);
  assert.equal(stale.phase, "stale");
  const ready = await loadStoredPriorities(fakeClient({ data: savedRow(live), error: null }), "fender", PUBLISHED_ROW);
  assert.equal(ready.phase, "ready");
  assert.equal(ready.phase === "ready" ? ready.publishedDay : null, "2026-11-03");
});

test("only the default selection shows the saved list", async () => {
  const live = assembleRoadmapPlan(await loadActionItemsInputs(reads(2), BRAND_FOCUS));
  const stored = parseStoredRow(savedRow(live))!;
  const ready: StoredPrioritiesRead = { phase: "ready", stored, publishedDay: "2026-11-03" };
  assert.equal(usableStoredPlan(ready, DEFAULT_SELECTION), stored);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, windowEnd: "2026-11-03" }), stored);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, windowEnd: "2026-10-20" }), null);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, mode: { kind: "range" } }), null);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, mode: { kind: "run" } }), null);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, engines: "search" }), null);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, source: "fixture" }), null);
  assert.equal(usableStoredPlan(ready, { ...DEFAULT_SELECTION, focusKey: priorityFocusKey({ kind: "category", key: "acoustics" }) }), null);
  for (const read of [{ phase: "off" }, { phase: "loading" }, { phase: "missing" }, { phase: "none", reason: "x" }] as StoredPrioritiesRead[]) {
    assert.equal(usableStoredPlan(read, DEFAULT_SELECTION), null, read.phase);
  }
  assert.equal(usableStoredPlan({ phase: "stale", stored, publishedRunId: "r4" }, DEFAULT_SELECTION), null);
});

test("the screen shows the saved list until the live plan settles, then the live plan", async () => {
  const settled = assembleRoadmapPlan(await loadActionItemsInputs(reads(2), BRAND_FOCUS));
  const stored: StoredPriorities = parseStoredRow(savedRow(settled))!;
  const pending = { ...settled, plan: PLAN_PENDING, sources: { phase: "loading" as const }, settled: false };

  const first = chooseRoadmapPlan(pending, stored);
  assert.equal(first.settled, true);
  assert.equal(first.origin.kind, "saved");
  assert.equal(first.sources.phase, "ready");
  assert.deepEqual(cells(first), cells(settled));

  const noSaved = chooseRoadmapPlan(pending, null);
  assert.equal(noSaved.settled, false);
  assert.equal(noSaved.plan, PLAN_PENDING);
  assert.equal(noSaved.origin.kind, "live");

  const liveNow = { ...settled, settled: true };
  const after = chooseRoadmapPlan(liveNow, stored);
  assert.equal(after.origin.kind, "live");
  assert.equal(after.plan, settled.plan);
});

test("the CSV downloads the saved list on the default selection and reads live otherwise", async () => {
  const live = assembleRoadmapPlan(await loadActionItemsInputs(reads(2), BRAND_FOCUS));
  const stored = parseStoredRow(savedRow(live))!;
  const scope = { mode: { kind: "month" as const }, windowEnd: null, engines: "all" as const, enginesReady: true };
  let liveReads = 0;
  const fromLive = async () => {
    liveReads += 1;
    return live;
  };
  const saved = await actionItemsPlanForDownload(scope, BRAND_FOCUS, async () => ({ phase: "ready", stored, publishedDay: "2026-11-03" }), fromLive);
  assert.equal(liveReads, 0);
  assert.equal(saved, stored.read);
  await actionItemsPlanForDownload(scope, BRAND_FOCUS, async () => ({ phase: "missing" }), fromLive);
  assert.equal(liveReads, 1);
  await actionItemsPlanForDownload({ ...scope, engines: "api" }, BRAND_FOCUS, async () => ({ phase: "ready", stored, publishedDay: null }), fromLive);
  assert.equal(liveReads, 2);
});

test("the saved list is off unless the flag is on", () => {
  assert.equal(prioritiesStoreEnabled(undefined), false);
  assert.equal(prioritiesStoreEnabled("1"), false);
  assert.equal(prioritiesStoreEnabled("on"), true);
});
