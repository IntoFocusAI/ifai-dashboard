// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/largest-line-pick.test.ts
// The largest-line pick (FDD X-22, Brian Magazu, 30 Nov 2026), now the ST-01 spoke dollar's fallback:
// a spoke's largest monthly analyst-estimate dollar figure, from its plan items and estimate lines.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ClientEstimates } from "../lib/estimates/live-inputs.ts";
import { buildClientEstimates } from "../lib/estimates/live-inputs.ts";
import type { EstimateLineId, EstimateResult } from "../lib/estimates/types.ts";
import { FIX_ROW_LINES, fixRowMonthly } from "../lib/fender-canvas/action-items-fix-list.ts";
import { formatMoneyShort } from "../lib/fender-canvas/format.ts";
import { opportunityCandidates, pickOpportunity } from "../lib/fender-canvas/largest-line-pick.ts";
import { priorityTrail } from "../lib/fender-canvas/priority-trail.ts";
import type { PlanItem } from "../lib/fender-canvas/roadmap-plan.ts";
import { loadEstimatesFixture } from "./fixtures/estimates/load.ts";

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
    line("miscategorized", 120_000, "Miscategorized listings"),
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

const pick = (spokeId: string, items: readonly PlanItem[] = plan, est: ClientEstimates | null = estimates) => pickOpportunity(opportunityCandidates(items, est, spokeId));

test("the largest monthly analyst-estimate dollar of each spoke, with its coverage and asterisk", () => {
  // Out of stock $47.7K a month beats Buy Box $29.5K, MAP $17.0K and Splintered $5.1K.
  const retail = pick("ecommerce")!;
  assert.equal(formatMoneyShort(retail.monthly), "$47.7K");
  assert.equal(retail.label, "Out of stock");
  assert.equal(retail.asterisk, true);
  assert.deepEqual(retail.coverage, { priced: 557, total: 641 });
  // The largest dollar figure on the dashboard is Missing Amazon specs, on AI Readiness.
  assert.equal(formatMoneyShort(pick("specs")!.monthly), "$140K");
  assert.equal(pick("specs")!.label, "Missing Amazon specs");
  // AI Search has no plan item with dollars: line 8 divided by 12; line 9 at $0 is not a candidate.
  assert.equal(formatMoneyShort(pick("aeo")!.monthly), "$3.12K");
  assert.equal(pick("aeo")!.label, "AI Search: Unbranded Discovery gap");
});

test("ties keep input order; line 6 sits on the specs bubble and lines a plan item carries are never counted twice", () => {
  const best = pickOpportunity([
    { monthly: 10, label: "a", asterisk: false, asteriskTip: null, coverage: null, rangeTip: null },
    { monthly: 12, label: "b", asterisk: false, asteriskTip: null, coverage: null, rangeTip: null },
    { monthly: 12, label: "c", asterisk: false, asteriskTip: null, coverage: null, rangeTip: null },
  ]);
  assert.equal(best?.label, "b");
  for (const spokeId of ["ecommerce", "specs", "aeo", "competitors"]) {
    const labels = opportunityCandidates(plan, estimates, spokeId).map((c) => c.label);
    assert.equal(labels.includes("Miscategorized listings"), spokeId === "specs", spokeId);
    assert.equal(new Set(labels).size, labels.length, `${spokeId}: no line twice`);
  }
});

test("dollar items (an AI slice, the Amazon bullets) compete on their monthly middle figure, range in the tip", () => {
  const slice = { trail: { title: "Publish exact official brand-site pages" } } as unknown as EstimateResult;
  const pages = { ...plan[0]!, slice, inputs: { ...plan[0]!.inputs, monthly: 150000, monthlyRange: { low: 12000, high: 600000, asterisk: true } } } as PlanItem;
  const bullets = item({ id: "signal:amazon_bullets", rank: 9, spokeId: "specs", tab: "Amazon A+ Matrix", tone: null, affected: 500, common: 1214, unit: "listings", monthly: 4000 });
  const best = pick("specs", [pages, ...plan.slice(1), bullets])!;
  assert.equal(formatMoneyShort(best.monthly), "$150K");
  assert.equal(best.label, "Publish exact official brand-site pages");
  assert.equal(best.rangeTip, "Range: $12.0K to $600K a month");
  assert.match(best.asteriskTip ?? "", /placeholder until the client gives its own/);
  // With only the bullets priced on AI Readiness, the bullets item carries it.
  const only = pick("specs", [plan[0]!, bullets], { ...estimates, lines: [] } as ClientEstimates)!;
  assert.equal(formatMoneyShort(only.monthly), "$4.00K");
});

for (const client of ["fender", "ledlenser"] as const) {
  test(`${client}: a plan item's candidate opens its Priorities card's trail, whose middle is the figure`, () => {
    const fx = loadEstimatesFixture(client);
    const est = buildClientEstimates(fx.listings, { rankCategory: fx.rankCategory, dataAsOf: fx.readOn });
    const ids = Object.keys(FIX_ROW_LINES).filter((id) => fixRowMonthly(id, est) != null);
    assert.ok(ids.length >= 1);
    for (const id of ids) {
      const monthly = fixRowMonthly(id, est)!;
      const it = item({ id, rank: 1, spokeId: "ecommerce", tab: "Tab", tone: null, affected: 1, common: 2, unit: "listings", monthly });
      const [cand] = opportunityCandidates([it], est, "ecommerce").filter((c) => c.monthly === monthly);
      assert.ok(cand?.trail, `${id}: opens a trail`);
      assert.deepEqual(cand.trail, priorityTrail(it, est), `${id}: same trail as Priorities`);
      assert.equal(formatMoneyShort(cand.monthly), formatMoneyShort(cand.trail.range!.mid), `${id}: figure = trail middle`);
    }
  });
}

test("an estimate line no item carries has no trail of its own (it opens Revenue Estimates)", () => {
  const fx = loadEstimatesFixture("fender");
  const est = buildClientEstimates(fx.listings, { rankCategory: fx.rankCategory, dataAsOf: fx.readOn });
  const lineOnly = opportunityCandidates([], est, "ecommerce");
  assert.ok(lineOnly.length > 0);
  for (const c of lineOnly) assert.equal(c.trail ?? null, null);
});
