// ST-01 story column (Worker 37.6): the story picks, the P1 spoke totals, the ledger, the clash
// rule and the no-repeat rule (docs/st01-story-spec.md sections 2 to 4).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import type { AiCallRow, AiCitationRow, AiSearchRead, AiSearchSnapshot } from "../lib/ai-search/types.ts";
import type { PriorityItem } from "../lib/canvas-sdk/types.ts";
import { resetActiveClientForTests } from "../lib/client/active-client.ts";
import type { ClientEstimates } from "../lib/estimates/live-inputs.ts";
import { catalogSalesCoverage, emptySalesSplit } from "../lib/estimates/sales-coverage.ts";
import type { EstimateLineId, EstimateResult } from "../lib/estimates/types.ts";
import { storyRestPan, STORY_COLUMN_RIGHT } from "../lib/canvas-sdk/story/useStoryRest.ts";
import { slideTimeShare } from "../lib/canvas-sdk/hover-frame.ts";
import type { CanvasSpec } from "../lib/canvas-sdk/types.ts";
import { brandFamilyWords } from "../lib/story/brand-words.ts";
import type { PlanItem } from "../lib/fender-canvas/roadmap-plan.ts";
import { storyActions } from "../lib/story/actions.ts";
import { buildStories, storyEyebrow, type StoryInput } from "../lib/story/build-stories.ts";
import { catalogHeadline, readinessHeadline, searchHeadline, radarHeadline } from "../lib/story/headline.ts";
import { FIGURE_OWNER, noRepeatProblems, storyFigures } from "../lib/story/no-repeat.ts";
import { aiSearchTotal, listingSpokeTotal } from "../lib/story/spoke-totals.ts";
import { storyForBubble, type Stories } from "../lib/story/types.ts";
import { stillOpenDollar } from "../lib/story/dollars.ts";
import { categoryTrend, stockCard, stockDay, stockTrend, trendStatus } from "../lib/story/cards.ts";
import { summarizeRun } from "../lib/ai-search/summary.ts";
import { PENDING_FIGURE_WORD } from "../lib/pending-figure.ts";
import { stillOpen } from "../lib/roadmap/progress.ts";
import { monthFigure, stillOpenFigureTip } from "../components/v3/live/progress/progress-copy.ts";

afterEach(() => resetActiveClientForTests(null));

let next = 0;
function call(category: string, outcome: "fender_win" | "competitor_win", brand: string, engine = "chatgpt"): AiCallRow {
  next += 1;
  return {
    id: `c${next}`,
    audit_run_id: "run-a",
    sim_id: next,
    engine,
    model: "m",
    category,
    prompt: `best ${category} for the money`,
    prompt_key: `k${next}`,
    prompt_kind: "commercial",
    call_status: "answered",
    outcome,
    primary_brand: brand,
    material_hallucination: "none",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-11-10T00:00:00Z",
  } as AiCallRow;
}

const RUN = { audit_run_id: "run-a", completed_at: "2026-11-27T00:00:00Z", published_at: "2026-11-27T00:00:00Z" };
const many = (n: number, make: () => AiCallRow) => Array.from({ length: n }, make);

function cite(c: AiCallRow, domain: string, position = 1): AiCitationRow {
  return { audit_run_id: "run-a", sim_id: c.sim_id, simulation_id: c.id, prompt_key: c.prompt_key, prompt_kind: "commercial", category: c.category, engine: c.engine, position, url: `https://${domain}/p/${c.id}`, domain, title: null };
}

/** Acoustics lost to Taylor, Electrics won; stores cited most; a guide in rival-led answers. */
function aiRead(): AiSearchRead {
  const acoustics = [...many(4, () => call("acoustics", "fender_win", "Fender")), ...many(14, () => call("acoustics", "competitor_win", "Taylor"))];
  const electrics = [...many(16, () => call("electrics", "fender_win", "Fender", "gemini")), ...many(4, () => call("electrics", "competitor_win", "Gibson", "gemini"))];
  const calls = [...acoustics, ...electrics];
  const citations = [
    ...calls.slice(0, 20).map((c) => cite(c, "sweetwater.com")),
    ...acoustics.filter((c) => c.outcome === "competitor_win").slice(0, 6).map((c) => cite(c, "guitarworld.com", 2)),
  ];
  const snapshot = { run: { audit_run_id: "run-a", completed_at: "2026-11-27T00:00:00Z", published_at: "2026-11-27T00:00:00Z" }, calls, probes: [], citations } as unknown as AiSearchSnapshot;
  return { phase: "ready", snapshot };
}

function item(id: string, spokeId: string, title: string): PriorityItem {
  return { id, title, why: "", impact: `${title}: 3 of 10`, severity: "high", spokeId, subTab: "Tab" } as PriorityItem;
}

const COMMAND: PriorityItem[] = [
  item("a1", "ecommerce", "Restock the listings"),
  item("a2", "specs", "Fill the specs"),
  item("a3", "ecommerce", "Win back the Buy Box"),
  item("a4", "aeo", "Pitch the guides"),
  item("a5", "ecommerce", "Merge the splintered listings"),
  item("a6", "competitors", "Publish comparison content"),
  item("a7", "specs", "Add A+ content"),
];

const PLAN = [
  { id: "signal:out_of_stock", tone: "danger", statusLabel: "Critical", open: { spokeId: "ecommerce", tab: "Out of Stock" }, inputs: {}, count: { label: "Out of stock", affected: 12, base: 200, unit: "listings", common: 300, partial: false } },
] as unknown as PlanItem[];

function input(patch: Partial<StoryInput> = {}): StoryInput {
  return {
    brand: "Fender",
    brandFamily: "Fender and Squier",
    site: "fender.com",
    buyBoxLine: false,
    ai: aiRead(),
    offers: { brand: 0, oneP: 40, threeP: 50, unknown: 10, noOffer: 5, active: 100 },
    listingContent: { rows: [], bulletsRead: 0, fullBullets: 0, aplusPresent: 0, aplusLivePresent: 30, aplusLiveRead: 90, videoPresent: 0, videoLivePresent: 0, videoLiveRead: 0 },
    requiredFields: { checked: 100, judged: 80, complete: 20, fieldsFound: 0, fieldsExpected: 0, noList: [{ productType: "ELECTRIC_LANTERN", label: "electric lantern", listings: 20 }], noListListings: 20, notCaptured: 0, notJudged: 0, byAsin: new Map() },
    plan: PLAN,
    planPending: false,
    commandItems: COMMAND,
    estimates: null,
    estimatesLoading: false,
    ...patch,
  };
}

const DIGIT = /\d/;

test("Summary: the ST-04 headline names the lost category's rival and the won category, with no figures", () => {
  const stories = buildStories(input());
  assert.equal(stories.summary.headline, "AI sends Acoustics shoppers to Taylor. Electrics shoppers still get Fender.");
  for (const story of Object.values(stories)) assert.ok(!DIGIT.test(story.headline), `${story.id} headline has a figure: ${story.headline}`);
  const [lost, won] = stories.summary.evidence;
  assert.equal(lost.label, "AI recommends Fender in Acoustics answers");
  assert.equal(lost.figure, "4 of 18");
  assert.deepEqual([lost.tone, lost.statusWord], ["danger", "Behind"]);
  assert.equal(won.figure, "16 of 20");
  assert.deepEqual([won.tone, won.statusWord], ["success", "On track"]);
  assert.equal(stories.summary.evidence.length, 2);
  assert.ok(!stories.summary.evidence.some((e) => e.id === "summary-buy-box-holder"), "a client that is not brand_led has no Buy Box line");
});

test("Summary: the Buy Box line shows for a brand_led client only, from the seller_type setting (Brian Magazu, 9 Dec 2026)", () => {
  const stories = buildStories(input({ buyBoxLine: true, brand: "Ledlenser", offers: { brand: 70, oneP: 5, threeP: 20, unknown: 5, noOffer: 0, active: 100 } }));
  assert.equal(stories.summary.evidence.at(-1)?.label, "Ledlenser's own store holds the Buy Box");
  assert.equal(stories.summary.evidence.at(-1)?.figure, "70 of 100 listings with an active offer");
});

test("Summary headline fallbacks: every category won, and too few answers to compare", () => {
  const won = [...many(16, () => call("electrics", "fender_win", "Fender")), ...many(12, () => call("amps", "fender_win", "Fender"))];
  const read = { phase: "ready", snapshot: { run: RUN, calls: won, probes: [], citations: [] } } as unknown as AiSearchRead;
  assert.equal(buildStories(input({ ai: read })).summary.headline, "AI recommends Fender in every category we track.");
  const thin = { phase: "ready", snapshot: { run: RUN, calls: many(3, () => call("amps", "fender_win", "Fender")), probes: [], citations: [] } } as unknown as AiSearchRead;
  assert.equal(buildStories(input({ ai: thin })).summary.headline, "Early read: too few AI answers in any category to compare yet.");
});

test("spoke evidence: out of stock on the common base, required fields with the asterisk, A+ on live pages", () => {
  const stories = buildStories(input());
  assert.deepEqual(stories.retail.evidence.map((e) => e.key), ["retail-out-of-stock", "retail-price-match"]);
  assert.equal(stories.retail.evidence[0].figure, "12 of 300 monitored listings");
  assert.equal(stories.retail.evidence[1].live, "price-match");
  assert.equal(stories.specs.evidence[0].figure, "20* of 80");
  assert.match(stories.specs.evidence[0].tip ?? "", /electric lantern/);
  assert.equal(stories.specs.evidence[1].figure, "30 of 90 live Amazon pages read");
});

test("AI Search and Radar evidence read the window's answers and citations", () => {
  const stories = buildStories(input());
  assert.equal(stories.aeo.headline, "AI learns about Fender mostly from stores, not fender.com.");
  // The count of answers that showed sources is a drill-down, not a column line (Brian Magazu, 10 Dec 2026).
  assert.deepEqual(stories.aeo.evidence.map((e) => e.figure), ["20 of 26 cited links", "in 20 of 38 answers"]);
  assert.ok(!stories.aeo.evidence.some((e) => e.label === "Answers that showed sources"));
  assert.equal(stories.aeo.evidence[1].label, "Most cited site: sweetwater.com");
  assert.equal(stories.competitors.headline, "AI recommends Taylor most in place of Fender, through guides Fender is missing from.");
  assert.deepEqual(stories.competitors.evidence.map((e) => [e.label, e.figure]), [
    ["AI recommends Taylor", "in 14 of 38 unbranded answers"],
    ["guitarworld.com cited", "in 6 of 18 answers a rival led"],
  ]);
});

test("Radar leaves out the top rival's share when the Radar bubble shows that same share (no category Behind)", () => {
  const calls = [...many(20, () => call("electrics", "fender_win", "Fender")), ...many(5, () => call("electrics", "competitor_win", "Gibson"))];
  const read = { phase: "ready", snapshot: { run: RUN, calls, probes: [], citations: [] } } as unknown as AiSearchRead;
  const keys = buildStories(input({ ai: read })).competitors.evidence.map((e) => e.key);
  assert.ok(!keys.includes("competitors-top-rival"));
});

test("clash rule: a spoke never repeats Action Items #1; with three rows it skips Summary's three", () => {
  assert.deepEqual(storyActions(COMMAND, null, 1).map((a) => a.rank), [1]);
  assert.deepEqual(storyActions(COMMAND, "ecommerce", 1).map((a) => a.rank), [3]);
  assert.deepEqual(storyActions(COMMAND, null, 3).map((a) => a.rank), [1, 2, 3]);
  assert.deepEqual(storyActions(COMMAND, "ecommerce", 3).map((a) => a.rank), [5]);
  assert.deepEqual(storyActions(COMMAND, "specs", 3).map((a) => a.rank), [7]);
  assert.equal(storyActions(COMMAND, "ecommerce", 1)[0].context, "Win back the Buy Box: 3 of 10");
});

test("no-repeat: every figure sits in its owner story, none twice, none equal to a visible hero, no action twice", () => {
  const stories = buildStories(input());
  const heroes = ["61.0%", "6.3%", "68.0%*", "58.6%", "+$1.69M* est."];
  assert.deepEqual(noRepeatProblems(stories, heroes, 1), []);
  assert.deepEqual(noRepeatProblems(stories, heroes, 3), []);
  for (const f of storyFigures(stories)) assert.equal(FIGURE_OWNER[f.key], f.story);
});

test("no-repeat catches a figure that repeats a hero or another story", () => {
  const stories = buildStories(input());
  assert.match(noRepeatProblems(stories, ["4 of 18"]).join("\n"), /summary-lost-named-first repeats a map hero/);
  const twice: Stories = { ...stories, aeo: { ...stories.aeo, evidence: [{ ...stories.summary.evidence[0] }] } };
  assert.match(noRepeatProblems(twice, []).join("\n"), /summary-lost-named-first shows in aeo/);
});

function line(lineId: EstimateLineId, mid: number | null): EstimateResult {
  const range = mid == null ? null : { low: mid / 2, mid, high: mid * 2 };
  return {
    lineId,
    status: range ? "estimated" : "not_available",
    range,
    label: "analyst estimate",
    asterisk: false,
    countsInTotal: true,
    trail: { lineId, title: lineId, means: "", formula: "", inputs: [], coverage: { total: 0, measured: 0, estimated: 0, notAvailable: 0, partial: false, tooltip: null, sentence: "" }, salesSources: emptySalesSplit(), benchmarks: [], sources: [], confidence: "medium", confidenceReason: "", notes: [], listings: [] },
  };
}

function estimates(lines: EstimateResult[], ai?: ClientEstimates["ai"]): ClientEstimates {
  return { lines, catalog: catalogSalesCoverage([]), dataAsOf: "2026-12-01", phase1: line("phase_1", 1200), ai } as unknown as ClientEstimates;
}

test("P1 spoke totals: the sum of the spoke's lines, MAP left out; adding the lows and the highs", () => {
  const est = estimates([line("out_of_stock", 1200), line("buy_box", 600), line("splintered", 240), line("map_leakage", 9999), line("missing_specs", 120)]);
  const total = listingSpokeTotal(est, "catalog_health_total");
  assert.equal(total.complete, true);
  assert.deepEqual(total.result.range, { low: 1020, mid: 2040, high: 4080 });
  assert.deepEqual(total.result.parts?.map((p) => p.lineId), ["out_of_stock", "buy_box", "splintered"]);
  const readiness = listingSpokeTotal(est, "ai_readiness_total");
  assert.equal(readiness.complete, false, "A+ and bullets are missing, so the story falls back to the largest line");
});

test("P1 AI Search total: lines 8 and 9 less the retailer share", () => {
  const ai = { phase: "ready", unbranded: line("ai_unbranded", 1000), branded: line("ai_branded", 200), retailerShare: 0.25, rates: { unbranded: null, branded: null } } as ClientEstimates["ai"];
  const total = aiSearchTotal(estimates([], ai));
  assert.equal(total?.complete, true);
  assert.deepEqual(total?.result.range, { low: 450, mid: 900, high: 1800 });
});

test("the spoke story's dollar is the P1 total a month, and its headline names the largest line", () => {
  const est = estimates([line("out_of_stock", 12_000), line("buy_box", 24_000), line("splintered", 1_200)]);
  const stories = buildStories(input({ estimates: est }));
  assert.equal(stories.retail.dollar?.figure, "$3.10K");
  assert.equal(stories.retail.dollar?.label, "Catalog Health total");
  assert.match(stories.retail.dollar?.tip ?? "", /^Range: /);
  assert.equal(stories.retail.headline, "A held-back Buy Box costs Fender the most on Amazon.");
});

test("an action's context line never repeats an evidence figure (the same N of M, or the same count in its story)", () => {
  const items = [item("a1", "ecommerce", "Restock"), { ...item("r1", "competitors", "Publish comparison content"), impact: "Taylor leads Acoustics: 14 of 38" }];
  const stories = buildStories(input({ commandItems: items }));
  assert.equal(stories.competitors.evidence[0].figure, "in 14 of 38 unbranded answers");
  assert.equal(stories.competitors.actions.one[0].context, "");
});

test("a spoke's fallback dollar is never MAP leakage, which sits beside the totals", () => {
  const map = { ...line("map_leakage", 99_000), countsInTotal: false };
  const est = estimates([line("missing_specs", 12_000), line("aplus", null), line("amazon_bullets", 1_200), map]);
  const dollar = buildStories(input({ estimates: est, plan: [] })).specs.dollar;
  assert.equal(dollar?.fallback, true);
  assert.equal(dollar?.label, "missing_specs");
  assert.equal(dollar?.figure, "$1.00K");
});

test("Catalog Health keeps its P1 total with a line missing: the asterisk, the missing line in the tooltip, never MAP (9 Dec 2026)", () => {
  const map = { ...line("map_leakage", 99_000), countsInTotal: false };
  const est = estimates([line("out_of_stock", 12_000), line("buy_box", null), line("splintered", 1_200), map]);
  const dollar = buildStories(input({ estimates: est, plan: [] })).retail.dollar;
  assert.equal(dollar?.fallback, false);
  assert.equal(dollar?.label, "Catalog Health total");
  assert.equal(dollar?.figure, "$1.10K*");
  assert.match(dollar?.tip ?? "", /left out: buy_box/);
});

test("Summary's card is the headline's category: the evidence row's N of M, its status word, rivals and the brand ranked", () => {
  const stories = buildStories(input());
  const card = stories.summary.card;
  assert.equal(card?.key, "summary-lost-named-first");
  assert.equal(card?.count, stories.summary.evidence.find((e) => e.key === card?.key)?.figure, "one source: the card shows the row's own figure");
  assert.equal(card?.big, "22%");
  assert.deepEqual(card?.status, { tone: "danger", word: "Behind" });
  assert.deepEqual(card?.ranks.map((r) => [r.rank, r.label, r.text, r.own]), [[1, "Taylor", "78%", false], [2, "Fender", "22%", true]]);
  assert.equal(buildStories(input({ ai: { phase: "loading" } as AiSearchRead })).summary.card?.big, PENDING_FIGURE_WORD);
});

test("the AI trend's last point is the card's figure; no earlier window means no change, and the reason sits in the tooltip", () => {
  const at = (c: AiCallRow, day: string) => ({ ...c, created_at: `${day}T12:00:00Z` });
  const old = [...many(2, () => at(call("acoustics", "fender_win", "Fender"), "2026-10-05")), ...many(8, () => at(call("acoustics", "competitor_win", "Taylor"), "2026-10-05"))];
  const now = [...many(4, () => at(call("acoustics", "fender_win", "Fender"), "2026-11-20")), ...many(6, () => at(call("acoustics", "competitor_win", "Taylor"), "2026-11-20"))];
  const trend = categoryTrend({ category: "acoustics", latest: 40, end: "2026-12-01", current: now, previous: old });
  assert.equal(trend.points.at(-1), 40);
  assert.equal(trend.delta, 20);
  const fresh = categoryTrend({ category: "acoustics", latest: 40, end: "2026-12-01", current: now, previous: [] });
  assert.equal(fresh.delta, null);
  assert.deepEqual(fresh.points, [40]);
  assert.match(fresh.tip ?? "", /no earlier 30-day window/);
});

test("the stock card counts the Out of Stock rows out of stock today; its trend ends on that count", () => {
  const rows = [
    { asin: "A1", title: "Fender Squier Debut Strat", offline_now: true, current_oos_days: 40, history_through: "2026-12-05" },
    { asin: "A2", title: "Fender Squier Debut Tele", offline_now: true, current_oos_days: 10, history_through: "2026-12-01" },
    { asin: "A3", title: "Fender Squier Bass", offline_now: false, current_oos_days: 0, history_through: "2026-12-05" },
  ];
  const card = stockCard({ rows, population: 20 });
  assert.equal(card.big, "10%");
  assert.equal(card.count, "2 of 20");
  assert.equal(card.countUnit, " listings on 5 Dec");
  assert.deepEqual(card.ranks.map((r) => [r.label, r.text]), [["31 to 90 days", "1"], ["30 days or less", "1"]]);
  const stretches = [
    { asin: "A1", start_day: "2026-10-27", end_day: "2026-12-05", ongoing: true },
    // Keepa last read A2 on 1 Dec: it keeps its last state, as offline_now does.
    { asin: "A2", start_day: "2026-11-22", end_day: "2026-12-01", ongoing: true },
    { asin: "A3", start_day: "2026-11-01", end_day: "2026-11-03", ongoing: false },
  ];
  const trend = stockTrend(stretches, 20, stockDay(rows)!, 90);
  assert.equal(trend.counts.at(-1), 2);
  assert.equal(trend.points.at(-1), card.share);
  assert.equal(trend.since, "since 5 Nov");
  assert.deepEqual(trendStatus(trend.delta, true), { tone: "danger", word: "Rising" });
  assert.deepEqual(trendStatus(-3, true), { tone: "success", word: "Improving" });
  assert.deepEqual(trendStatus(0.4, true), { tone: "neutral", word: "Steady" });
});

test("Catalog Health's eyebrow names Amazon and Keepa, with no AI engines tooltip", () => {
  const stories = buildStories(input());
  assert.equal(stories.retail.eyebrow, "Fender and Squier · Amazon · Keepa daily");
  assert.equal(stories.retail.eyebrowTip ?? null, null);
});

test("headline patterns and their fallbacks", () => {
  assert.equal(catalogHeadline("out_of_stock", "Fender"), "Out-of-stock days cost Fender the most on Amazon.");
  assert.equal(catalogHeadline(null, "Fender"), "Fender's Amazon listings are selling as they should.");
  assert.equal(readinessHeadline("missing_specs", "Ledlenser"), "AI cannot read Ledlenser's Amazon specs.");
  assert.equal(readinessHeadline(null, "Ledlenser"), "AI can read Ledlenser's product facts on Amazon.");
  assert.equal(searchHeadline("fender_owned", "Fender", "fender.com"), "AI learns about Fender mostly from fender.com.");
  assert.equal(radarHeadline(null, "Fender", false), "AI recommends no rival in place of Fender.");
});

test("still open is Roadmap · Progress's figure: the same function, rule and words (one source)", () => {
  const parts = [line("out_of_stock", 1200), line("buy_box", 2400), line("missing_specs", 120)];
  const base = { ...estimates(parts), phase1: { ...line("phase_1", 3720), parts } };
  // No AI read joined: the measured total is Phase 1 alone, with the asterisk.
  const est = base as unknown as ClientEstimates;
  const progress = stillOpen(est);
  assert.ok(progress && progress !== "loading");
  assert.equal(stillOpenDollar(est)?.figure, monthFigure(progress.sum, progress.result));
  assert.equal(stillOpenDollar(est)?.figure, "$310*");
  assert.equal(stillOpenDollar(est)?.tip, stillOpenFigureTip(progress.sum, progress.result));
  assert.equal(stillOpenDollar(est)?.key, "summary-still-open");
  // With lines 8 and 9 ($1,200 + $1,200 a year, retailer share 50%): ($3,720 + $1,200) / 12 = $410.
  const ai = { phase: "ready", unbranded: line("ai_unbranded", 1200), branded: line("ai_branded", 1200), retailerShare: 0.5, rates: { unbranded: null, branded: null } };
  const withAi = { ...base, ai } as unknown as ClientEstimates;
  assert.equal(stillOpenDollar(withAi)?.figure, "$410");
  // Won back comes off: $410 - $100 = $310.
  assert.equal(stillOpenDollar(withAi, { low: 100, mid: 100, high: 100 })?.figure, "$310");
  const again = stillOpen(withAi, { low: 100, mid: 100, high: 100 });
  assert.ok(again && again !== "loading");
  assert.equal(stillOpenDollar(withAi, { low: 100, mid: 100, high: 100 })?.figure, monthFigure(again.sum, again.result));
  assert.equal(buildStories(input({ estimates: withAi })).summary.dollar?.figure, "$410");
  // While the AI read loads, the figure waits.
  assert.equal(stillOpenDollar({ ...base, ai: { phase: "loading" } } as unknown as ClientEstimates)?.figure, PENDING_FIGURE_WORD);
});

test("hover map: only the four data spokes swap the column", () => {
  assert.equal(storyForBubble("spoke-retail"), "retail");
  assert.equal(storyForBubble("spoke-competitors"), "competitors");
  assert.equal(storyForBubble("spoke-fixes"), "summary");
  assert.equal(storyForBubble(null), "summary");
});

test("rest pan: centers the main bubbles right of the open column, never zooms", () => {
  const spec = (minX: number) => ({ viewBox: { w: 1600, h: 1000 }, nodes: [{ id: "hub", x: 800, y: 500, r: 100 }, { id: "left", x: minX + 130, y: 500, r: 100 }] }) as unknown as CanvasSpec;
  const size = { w: 1600, h: 1000, left: 0 };
  // Bubbles span 500 to 930 (halo included): centered in 354 to 1600.
  assert.equal(storyRestPan(spec(500), size), Math.round((STORY_COLUMN_RIGHT + 1600) / 2 - (500 + 930) / 2));
  // Folded: centered on the full width.
  assert.equal(storyRestPan(spec(500), size, 0), Math.round(1600 / 2 - (500 + 930) / 2));
  // Too wide for the free area: the bubbles keep clear of the column instead.
  const wide = { viewBox: { w: 1600, h: 1000 }, nodes: [{ id: "a", x: 130, y: 500, r: 100 }, { id: "b", x: 1570, y: 500, r: 100 }] } as unknown as CanvasSpec;
  assert.equal(storyRestPan(wide, size), STORY_COLUMN_RIGHT);
  assert.equal(storyRestPan(spec(100), { w: 0, h: 0, left: 0 }), 0);
});

test("hover slide timing: satellites show once the eased camera has carried them clear", () => {
  assert.equal(slideTimeShare(0), 0);
  assert.equal(slideTimeShare(1), 1);
  assert.ok(Math.abs(slideTimeShare(0.5) - 0.5) < 0.02, "the ease is symmetric");
  assert.ok(slideTimeShare(0.2) > 0.2 && slideTimeShare(0.2) < slideTimeShare(0.4), "eases in, and grows with distance");
});

test("eyebrow brand words come from the lead brand label, never a client name in code", () => {
  assert.equal(brandFamilyWords("Fender/Squier"), "Fender and Squier");
  assert.equal(brandFamilyWords("Ledlenser"), "Ledlenser");
  const stories = buildStories(input());
  assert.equal(stories.summary.eyebrow, "Fender and Squier · 2 AI engines");
  assert.equal(stories.summary.eyebrowTip, "AI engines that answered in the date pill's window: ChatGPT, Gemini.");
});

test("an action's context line that is a visible hero's share keeps the title only, on the story where that hero shows", () => {
  // "Win back the Buy Box: 3 of 10" is 30.0%: a satellite of Catalog Health prints 30.0%.
  const heroes = { main: ["60.1%"], satellites: { "spoke-retail": ["30.0%*"] } };
  const stories = buildStories(input({ heroes }));
  assert.equal(stories.retail.actions.one[0].context, "");
  assert.equal(stories.specs.actions.one[0].context, "Fill the specs: 3 of 10", "a hero on another spoke's satellite is not visible there");
  assert.deepEqual(noRepeatProblems(stories, [...heroes.main, ...heroes.satellites["spoke-retail"]]), []);
  assert.match(noRepeatProblems(stories, ["22.2%"]).join("\n"), /summary-lost-named-first repeats a map hero \(4 of 18\)/, "4 of 18 is the 22.2% a hero prints");
});

test("the Competitive Radar story shows no dollar card (Brian Magazu, 8 Dec 2026); the other stories keep theirs", () => {
  const slice = { ...line("ai_unbranded", 120_000), rangeOnly: true };
  const est = { ...estimates([line("out_of_stock", 12_000), line("buy_box", 2_400), line("splintered", 1_200)]), slices: { outreach: slice, exactPages: slice, byPublication: new Map() } } as unknown as ClientEstimates;
  const stories = buildStories(input({ estimates: est }));
  assert.equal(stories.competitors.dollar, null);
  assert.ok(stories.retail.dollar?.figure.startsWith("$"));
  assert.deepEqual(noRepeatProblems(stories, []), []);
});

test("while Action Items' order is read, every story's action slot is pending (never an empty gap)", () => {
  const stories = buildStories(input({ planPending: true }));
  for (const story of Object.values(stories)) assert.equal(story.actionsPending, true);
  assert.equal(buildStories(input()).summary.actionsPending, false);
});

test("one formatter prints still open with its asterisk on the story and on Roadmap · Progress", () => {
  assert.equal(monthFigure({ mid: 142_000 }, { asterisk: true }), "$142K*");
  assert.equal(monthFigure({ mid: 142_000 }, { asterisk: false }), "$142K");
  assert.equal(monthFigure({ mid: 0 }), "$0");
});

test("A-12: Summary's card carries the unread tally Category Battlecards marks; none unread, no asterisk", () => {
  const read = aiRead();
  if (read.phase !== "ready") throw new Error("ready");
  const clean = buildStories(input()).summary.card;
  assert.equal(clean?.unread?.unread, 0);
  const unread = many(3, () => ({ ...call("electrics", "fender_win", "Fender"), outcome: "unread" }) as unknown as AiCallRow);
  const calls = [...read.snapshot.calls, ...unread];
  const marked = buildStories(input({ ai: { phase: "ready", snapshot: { ...read.snapshot, calls } } })).summary.card;
  assert.equal(marked?.unread?.unread, 3);
  assert.equal(marked?.unread?.answered, (clean?.unread?.answered ?? 0) + 3);
  // The same tally Category Battlecards' hero passes to UnreadMark.
  const tally = summarizeRun({ ...read.snapshot, calls }).roles.unbranded;
  assert.deepEqual(marked?.unread, { answered: tally.answered, unread: tally.unread });
});

test("one source (decision 242): Catalog Health's card and analysis line both count against all monitored listings", () => {
  const live = readFileSync(new URL("../components/v3/story/StoryCardLive.tsx", import.meta.url), "utf8");
  assert.match(live, /monitoredListingsTotal\(retail\.snapshot\)/);
  assert.match(live, /stockCard\(\{ rows: read\.rows, population: monitored \}\)/);
  assert.match(live, /stockTrend\(read\.stretches, monitored,/);
  // The analysis line reads the plan's common base, which rankPlan sets from monitoredListingsTotal.
  assert.equal(buildStories(input()).retail.evidence[0].figure, "12 of 300 monitored listings");
  const row = { asin: "A1", title: null, offline_now: true, current_oos_days: 3, history_through: "2026-12-05" };
  assert.equal(stockCard({ rows: [row], population: 300 }).count, "1 of 300");
});

function readWith(engines: Array<[string, string]>, choice?: "all" | "search" | "api"): AiSearchRead {
  const calls = engines.map(([engine, status]) => ({ ...call("electrics", "fender_win", "Fender", engine), call_status: status }) as AiCallRow);
  const snapshot = { run: RUN, calls, probes: [], citations: [], ...(choice ? { engineScope: { choice, probesBefore: [] } } : {}) } as unknown as AiSearchSnapshot;
  return { phase: "ready", snapshot };
}

test("Eyebrow counts engines that answered, even when none resolved a brand", () => {
  const ai = readWith([["chatgpt", "answered"], ["gemini", "answered"], ["perplexity", "answered"]]);
  const noPick = ai.phase === "ready" ? { ...ai, snapshot: { ...ai.snapshot, calls: ai.snapshot.calls.map((c) => ({ ...c, outcome: "no_clear_pick", primary_brand: null })) } } : ai;
  assert.equal(storyEyebrow({ brandFamily: "Fender and Squier", ai: noPick as AiSearchRead }), "Fender and Squier · 3 AI engines");
});

test("Eyebrow names the engine group the Engines switch chose", () => {
  const search: Array<[string, string]> = [["chatgpt", "answered"], ["gemini", "answered"], ["perplexity", "answered"]];
  const api: Array<[string, string]> = ["openai_api", "claude_api", "gemini_api", "grok_api", "crescent_api"].map((e) => [e, "answered"]);
  const eyebrow = (ai: AiSearchRead) => storyEyebrow({ brandFamily: "Fender and Squier", ai });
  assert.equal(eyebrow(readWith([...search, ...api], "all")), "Fender and Squier · 8 AI engines");
  assert.equal(eyebrow(readWith([...search, ...api])), "Fender and Squier · 8 AI engines");
  assert.equal(eyebrow(readWith(search, "search")), "Fender and Squier · 3 search engines");
  assert.equal(eyebrow(readWith(api, "api")), "Fender and Squier · 5 API engines");
});
