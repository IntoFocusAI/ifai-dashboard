// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/hub-slot-picks.test.ts
// FDD X-22 (Brian Magazu, 30 Nov 2026): each data bubble's cards are its worst status figure on
// the common base, its largest monthly analyst-estimate dollar figure, and its best-ranked action.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PriorityItem } from "../lib/canvas-sdk/types.ts";
import type { ClientEstimates } from "../lib/estimates/live-inputs.ts";
import type { EstimateLineId, EstimateResult } from "../lib/estimates/types.ts";
import { buildHubSlots, hubSlotInputsPending, type HubSlotInput } from "../lib/fender-canvas/hub-slots.ts";
import { pickGap, pickOpportunity, type GapCandidate } from "../lib/fender-canvas/hub-slot-picks.ts";
import type { PlanItem } from "../lib/fender-canvas/roadmap-plan.ts";

type ItemSpec = {
  id: string;
  rank: number;
  spokeId: string;
  tab: string;
  tone: PlanItem["tone"];
  affected: number | null;
  common: number;
  unit: "listings" | "answers";
  monthly: number | null;
  label?: string;
  partial?: boolean;
};

function item(spec: ItemSpec): PlanItem {
  const count =
    spec.affected == null
      ? null
      : { label: spec.label ?? spec.id, affected: spec.affected, base: spec.common, unit: spec.unit, common: spec.common, partial: spec.partial ?? false };
  return {
    id: spec.id,
    kind: "finding",
    rank: spec.rank,
    phase: null,
    label: spec.label ?? spec.id,
    percent: "",
    ratio: null,
    tone: spec.tone,
    statusLabel: "",
    fact: "",
    action: "",
    needsAction: true,
    noReading: false,
    loading: false,
    partial: spec.partial ? { reason: "stale", missing: "Some checks are older than two days", source: "view" } : null,
    open: { spokeId: spec.spokeId, tab: spec.tab },
    siteType: null,
    pages: [],
    evidence: null,
    categories: [],
    inputs: { affected: spec.affected, base: spec.common, unit: spec.unit, monthly: spec.monthly, effort: "S", dependsOn: [], tier: "action" },
    share: null,
    reason: `Reason for ${spec.id}.`,
    count,
    title: `Task for ${spec.id}`,
  } as PlanItem;
}

// Shaped on the live Fender plan, 30 Nov 2026 (ranks, tones, counts and monthly dollars).
const plan: PlanItem[] = [
  item({ id: "finding:exact_official_product", rank: 1, spokeId: "specs", tab: "Findability", tone: "danger", affected: 1010, common: 1214, unit: "listings", monthly: null, label: "Listings without an exact official product page" }),
  item({ id: "own:pages", rank: 2, spokeId: "specs", tab: "Brand-Site Specs", tone: "danger", affected: 731, common: 1214, unit: "listings", monthly: null }),
  item({ id: "finding:map_leakage", rank: 3, spokeId: "ecommerce", tab: "MAP Leakage", tone: "danger", affected: 313, common: 1214, unit: "listings", monthly: 16992, label: "MAP Leakage", partial: true }),
  item({ id: "signal:missing_specs", rank: 4, spokeId: "specs", tab: "Amazon Specs", tone: null, affected: 910, common: 1214, unit: "listings", monthly: 139514 }),
  item({ id: "signal:out_of_stock", rank: 5, spokeId: "ecommerce", tab: "Out of Stock", tone: null, affected: 641, common: 1214, unit: "listings", monthly: 47695 }),
  item({ id: "source:guitarworld.com", rank: 6, spokeId: "aeo", tab: "Citation Ecosystem", tone: null, affected: 3356, common: 14210, unit: "answers", monthly: null }),
  item({ id: "signal:rival:acoustics", rank: 13, spokeId: "competitors", tab: "Category Battlecards", tone: null, affected: 952, common: 14210, unit: "answers", monthly: null }),
  item({ id: "finding:buy_box", rank: 16, spokeId: "ecommerce", tab: "Suppressed Listings", tone: "warning", affected: 50, common: 1214, unit: "listings", monthly: 29470 }),
  item({ id: "finding:splintered_bundles", rank: 17, spokeId: "ecommerce", tab: "Splintered Listings", tone: "danger", affected: 40, common: 1214, unit: "listings", monthly: 5098 }),
  item({ id: "finding:unbranded_discovery", rank: 28, spokeId: "aeo", tab: "Run Details", tone: "warning", affected: 3044, common: 14210, unit: "answers", monthly: null, label: "Unbranded answers Fender did not lead", partial: true }),
];

function line(lineId: EstimateLineId, mid: number | null, title: string): EstimateResult {
  return {
    lineId,
    status: mid == null ? "not_available" : "estimated",
    range: mid == null ? null : { low: mid / 2, mid, high: mid * 2 },
    label: "analyst estimate",
    asterisk: mid != null,
    countsInTotal: true,
    trail: { title, coverage: { total: 641, measured: 300, estimated: 257, notAvailable: 84, partial: true, tooltip: "Based on 557 of 641 listings", sentence: "" } },
  } as unknown as EstimateResult;
}

const estimates = {
  dataAsOf: "2026-11-30",
  lines: [
    line("out_of_stock", 572343, "Out of stock"),
    line("buy_box", 358557, "Buy Box withheld"),
    line("map_leakage", 203907, "MAP leakage (retail value below MAP)"),
    line("splintered", 61177, "Splintered listings"),
    line("missing_specs", 1674165, "Missing Amazon specs"),
    line("miscategorized", 9_999_999, "Miscategorized listings"),
    line("aplus", 27236, "Weak or missing A+ content"),
  ],
  ai: {
    phase: "ready",
    unbranded: line("ai_unbranded", 37422, "AI Search: Unbranded Discovery gap"),
    branded: line("ai_branded", 0, "AI Search: Branded Consideration"),
    retailerShare: null,
    rates: { unbranded: null, branded: null },
  },
} as unknown as ClientEstimates;

/** Priorities' queue from the plan, as command-center-from-live builds it: positions are ranks. */
function queue(items: PlanItem[]): PriorityItem[] {
  return [...items]
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => ({
      id: entry.id,
      title: entry.title,
      why: entry.reason,
      severity: entry.tone === "danger" ? "critical" : entry.tone === "warning" ? "high" : "moderate",
      spokeId: entry.open.spokeId,
      subTab: entry.open.tab,
    }));
}

function feeds(overrides: Partial<HubSlotInput> = {}) {
  return buildHubSlots({
    suppressed: "loading",
    ai: { phase: "loading" },
    findability: { phase: "loading" },
    missingSpecPages: null,
    phaseOneValue: "",
    phaseOneDetail: "",
    commandItems: queue(plan),
    plan,
    estimates,
    ...overrides,
  });
}

test("gap: worst status first, then the most listings or answers on the common base, as N of M", () => {
  const f = feeds();
  const retail = f["spoke-retail"].slots[0];
  // MAP leakage (Critical, 313) beats Buy Box (At risk) and Splintered (Critical, 40); Out of stock (no status, 641) ranks after both.
  assert.equal(retail.figure, "313*");
  assert.equal(retail.label, "MAP Leakage");
  assert.equal(retail.tone, "danger");
  assert.deepEqual([retail.chart?.part, retail.chart?.total, retail.chart?.unit], [313, 1214, "monitored listings"]);
  assert.equal(retail.subTab, "MAP Leakage");
  const specs = f["spoke-specs"].slots[0];
  assert.equal(specs.figure, "1,010");
  assert.equal(specs.label, "Listings without an exact official product page");
  const ai = f["spoke-aeo"].slots[0];
  // Unbranded Discovery (At risk) beats every unrated AI item, and counts on all resolved AI answers.
  assert.equal(ai.figure, "3,044*");
  assert.deepEqual([ai.chart?.part, ai.chart?.total, ai.chart?.unit], [3044, 14210, "resolved AI answers"]);
  assert.equal(ai.tone, "warning");
});

test("gap: the order is severity first, so a small Critical figure beats a large unrated one", () => {
  const base = { common: 100, unit: "listings" as const, label: "x", partial: false, partialTip: null, spokeId: "ecommerce" };
  const picked = pickGap([
    { ...base, tone: "neutral", affected: 90, label: "unrated" },
    { ...base, tone: "warning", affected: 60, label: "at risk" },
    { ...base, tone: "danger", affected: 5, label: "critical small" },
    { ...base, tone: "danger", affected: 7, label: "critical larger" },
  ] as GapCandidate[]);
  assert.equal(picked?.label, "critical larger");
});

test("opportunity: the largest monthly analyst-estimate dollar in the bubble, labeled and opening Revenue Estimates", () => {
  const f = feeds();
  const retail = f["spoke-retail"].slots[1];
  // Out of stock $47.7K a month beats Buy Box $29.5K, MAP $17.0K and Splintered $5.1K.
  assert.equal(retail.figure, "$47.7K*");
  assert.equal(retail.label, "Out of stock");
  assert.match(retail.detail, /^Analyst estimate, a month\. Priced on 557 of 641 listings\.$/);
  assert.equal(retail.upside, true);
  assert.equal(retail.tone, "neutral");
  assert.equal(retail.spokeId, "suggestions");
  assert.equal(retail.subTab, "Revenue Estimates");
  // The largest dollar figure on the dashboard is Missing Amazon specs, on AI Readiness.
  assert.equal(f["spoke-specs"].slots[1].figure, "$140K*");
  assert.equal(f["spoke-specs"].slots[1].label, "Missing Amazon specs");
  // AI Search has no plan item with dollars: line 8 (Unbranded Discovery) divided by 12; line 9 at $0 is not a candidate.
  assert.equal(f["spoke-aeo"].slots[1].figure, "$3.12K*");
  assert.equal(f["spoke-aeo"].slots[1].label, "AI Search: Unbranded Discovery gap");
});

test("opportunity: the held line and lines a plan item carries are never counted twice", () => {
  const candidates = pickOpportunity([
    { monthly: 10, label: "a", asterisk: false, asteriskTip: null, coverage: null, rangeTip: null },
    { monthly: 12, label: "b", asterisk: false, asteriskTip: null, coverage: null, rangeTip: null },
  ]);
  assert.equal(candidates?.label, "b");
  const f = feeds();
  // Miscategorized (held until D-12) is not on any bubble, even at the largest figure.
  for (const feed of Object.values(f)) assert.notEqual(feed.slots[1].label, "Miscategorized listings");
});

test("action: the bubble's best-ranked item, with its central rank; AI Readiness holds Priorities #1", () => {
  const f = feeds();
  assert.equal(f["spoke-specs"].slots[2].figure, "#1");
  assert.equal(f["spoke-specs"].slots[2].label, "Task for finding:exact_official_product");
  assert.equal(f["spoke-retail"].slots[2].figure, "#3");
  assert.equal(f["spoke-aeo"].slots[2].figure, "#6");
  assert.equal(f["spoke-competitors"].slots[2].figure, "#7");
});

test("a bubble with no item for a slot keeps its own live card, never Not available*", () => {
  const f = feeds();
  // Competitive Radar has no dollar item: its own strongest-category card shows (loading here).
  const radar = f["spoke-competitors"].slots;
  assert.equal(radar[1].role, "opportunity");
  assert.equal(radar[1].upside, undefined);
  assert.equal(radar[1].spokeId, "competitors");
  // With no plan (first paint), every bubble keeps its own cards.
  const bare = feeds({ plan: null, estimates: null });
  assert.equal(bare["spoke-retail"].slots[0].label, "Suppressed listings");
  assert.equal(bare["spoke-retail"].slots[1].label, "Listings outside this gap");
  for (const feed of Object.values(f)) for (const slot of feed.slots) assert.doesNotMatch(slot.figure, /Not available/);
});

test("the panel tooltip names each card's freshness and the asterisk's reason", () => {
  const tip = feeds()["spoke-retail"].tip ?? "";
  assert.match(tip, /Performance gap: .*Some checks are older than two days\./);
  // The card shows the middle figure; its range goes in the panel tooltip (Brian Magazu, 30 Nov 2026).
  assert.match(tip, /Opportunity: Range: \$23\.8K to \$95\.4K a month\. Analyst estimate, sales data as of Nov 30, 2026\. Based on 557 of 641 listings\./);
  assert.doesNotMatch(tip, /—/);
});

test("opportunity: PR 300's dollar items (an AI slice, the Amazon bullets) compete on their monthly middle figure", () => {
  const slice = { trail: { title: "Publish exact official brand-site pages" } } as unknown as EstimateResult;
  const pages = { ...plan[0]!, slice, inputs: { ...plan[0]!.inputs, monthly: 150000, monthlyRange: { low: 12000, high: 600000, asterisk: true } } } as PlanItem;
  const bullets = item({ id: "signal:amazon_bullets", rank: 9, spokeId: "specs", tab: "Amazon A+ Matrix", tone: null, affected: 500, common: 1214, unit: "listings", monthly: 4000 });
  const withSlices = [pages, ...plan.slice(1), bullets];
  const f = feeds({ plan: withSlices, commandItems: queue(withSlices) });
  const card = f["spoke-specs"].slots[1];
  // $150K a month (the slice's mid) beats Missing Amazon specs at $140K and the bullets at $4K.
  assert.equal(card.figure, "$150K*");
  assert.equal(card.label, "Publish exact official brand-site pages");
  assert.equal(card.detail, "Analyst estimate, a month.");
  const tip = f["spoke-specs"].tip ?? "";
  assert.match(tip, /Opportunity: Range: \$12\.0K to \$600K a month\./);
  assert.match(tip, /placeholder until the client gives its own/);
  // With only the bullets priced on AI Readiness (Ledlenser), the bullets item carries the card.
  const onlyBullets = [plan[0]!, bullets];
  const g = feeds({ plan: onlyBullets, commandItems: queue(onlyBullets), estimates: { ...estimates, lines: [] } as ClientEstimates });
  assert.equal(g["spoke-specs"].slots[1].figure, "$4.00K");
  assert.equal(g["spoke-specs"].slots[1].upside, true);
});

// Worker 33.19: a plan item's Opportunity card opens the same per-month trail as its Priorities card.
import { buildClientEstimates } from "../lib/estimates/live-inputs.ts";
import {
  FIX_ROW_LINES,
  fixRowMonthly,
} from "../lib/fender-canvas/action-items-fix-list.ts";
import { formatMoneyShort } from "../lib/fender-canvas/format.ts";
import {
  opportunityCandidates,
  opportunitySlot,
} from "../lib/fender-canvas/hub-slot-picks.ts";
import { priorityTrail } from "../lib/fender-canvas/priority-trail.ts";
import { loadEstimatesFixture } from "./fixtures/estimates/load.ts";

for (const client of ["fender", "ledlenser"] as const) {
  test(`${client}: an opportunity card's trail is its Priorities card's trail, and its figure is the trail's`, () => {
    const fx = loadEstimatesFixture(client);
    const est = buildClientEstimates(fx.listings, {
      rankCategory: fx.rankCategory,
      dataAsOf: fx.readOn,
    });
    const ids = Object.keys(FIX_ROW_LINES).filter(
      (id) => fixRowMonthly(id, est) != null,
    );
    assert.ok(ids.length >= 1);
    for (const id of ids) {
      const monthly = fixRowMonthly(id, est)!;
      const it = item({
        id,
        rank: 1,
        spokeId: "ecommerce",
        tab: "Tab",
        tone: null,
        affected: 1,
        common: 2,
        unit: "listings",
        monthly,
      });
      const [cand] = opportunityCandidates([it], est, "ecommerce").filter(
        (c) => c.monthly === monthly,
      );
      assert.ok(cand, `${id}: a candidate`);
      const slot = opportunitySlot(cand);
      assert.deepEqual(
        slot.trail,
        priorityTrail(it, est),
        `${id}: same trail as Priorities`,
      );
      assert.ok(slot.trail, `${id}: opens a trail`);
      assert.equal(
        slot.figure.replace("*", ""),
        formatMoneyShort(slot.trail.range!.mid),
        `${id}: card figure = trail middle`,
      );
    }
  });
}

test("an AI slice's card opens its slice a month; an estimate line no item carries keeps Revenue Estimates", () => {
  const fx = loadEstimatesFixture("fender");
  const est = buildClientEstimates(fx.listings, {
    rankCategory: fx.rankCategory,
    dataAsOf: fx.readOn,
  });
  const base = est.lines.find((l) => l.status === "estimated" && l.range)!;
  const slice = {
    ...base,
    lineId: "ai_actuation" as const,
    rangeOnly: true,
    asterisk: true,
  };
  const monthly = slice.range!.mid / 12;
  const it = item({
    id: "source:guitarworld.com",
    rank: 1,
    spokeId: "aeo",
    tab: "Citation Ecosystem",
    tone: null,
    affected: 1,
    common: 2,
    unit: "answers",
    monthly,
  });
  (it.inputs as { monthlyRange?: unknown }).monthlyRange = {
    low: slice.range!.low / 12,
    high: slice.range!.high / 12,
    asterisk: true,
  };
  (it as { slice?: unknown }).slice = slice;
  const card = opportunitySlot(
    pickOpportunity(opportunityCandidates([it], null, "aeo"))!,
  );
  assert.equal(card.trail?.lineId, "ai_actuation");
  assert.equal(
    formatMoneyShort(card.trail!.range!.mid),
    formatMoneyShort(monthly),
  );
  const lineOnly = opportunityCandidates([], est, "ecommerce");
  assert.ok(lineOnly.length > 0);
  for (const c of lineOnly) assert.equal(opportunitySlot(c).trail, null);
});

// Worker 33.20: a card holds its figure until every input its pick depends on has loaded.
test("cards hold while the plan loads, and the dollar card holds while estimates or AI slices load", async () => {
  const { PLAN_PENDING } = await import("../lib/fender-canvas/plan-settled.ts");
  const bubbles = ["spoke-retail", "spoke-aeo", "spoke-specs", "spoke-competitors"];
  const pendingPlan = feeds({ plan: PLAN_PENDING });
  for (const id of bubbles) {
    assert.deepEqual(pendingPlan[id].slots.map((s) => s.figure), ["Loading", "Loading", "Loading"], `${id}: every card holds while the plan loads`);
    assert.ok(pendingPlan[id].slots.every((s) => !s.chart && !s.trail), `${id}: held cards keep one form`);
  }
  // Estimates still loading: the dollar card holds, the plan-only cards show.
  const estimatesLoading = feeds({ estimates: null, estimatesLoading: true });
  for (const id of bubbles) {
    assert.equal(estimatesLoading[id].slots[1].figure, "Loading");
    assert.notEqual(estimatesLoading[id].slots[0].figure, "Loading");
  }
  // The AI answers are in but the official-page read is not: the slices are not final, so the dollar card holds.
  const base = { suppressed: "loading", findability: { phase: "loading" }, missingSpecPages: null, phaseOneValue: "", phaseOneDetail: "", commandItems: [], plan, estimates } as HubSlotInput;
  const aiReady = { phase: "ready" } as HubSlotInput["ai"];
  assert.equal(hubSlotInputsPending({ ...base, ai: aiReady }).estimates, true);
  assert.equal(hubSlotInputsPending({ ...base, ai: aiReady, findability: { phase: "ready", rows: [], dealerBundleLoaded: true } }).estimates, false);
  // No estimates at all: the AI's own card has nothing to wait for.
  assert.equal(hubSlotInputsPending({ ...base, ai: aiReady, estimates: null }).estimates, false);
  // Everything settled: the final figure, once.
  assert.notEqual(feeds()["spoke-retail"].slots[1].figure, "Loading");
});
