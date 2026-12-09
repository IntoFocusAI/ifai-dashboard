// The MAP exception (Brian Magazu, 9 Dec 2026, option A): a Critical MAP finding ranks and shows as
// At risk for a brand that sells mainly through partners (seller_type partner_led), and stays
// Critical for a brand that sells direct (brand_led). Keyed on the client settings, never a name.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getClientSettings, listClientKeys, resetActiveClientForTests } from "../lib/client/active-client.ts";
import { FIX_LIST_PRIORITY_RULE, partnerLedClient, rankFixList, type FixListInput } from "../lib/fender-canvas/action-items-fix-list.ts";
import type { BriefingFinding, BriefingFindingId } from "../lib/fender-canvas/briefing-retail-lead.ts";
import { PRIORITIES_DESC } from "../lib/fender-canvas/command-center-from-live.ts";
import { MAP_SEVERITY_SENTENCE, sellerModelSeverity } from "../lib/fender-canvas/priority-rank.ts";
import { buildPlan } from "../lib/fender-canvas/roadmap-plan.ts";

afterEach(() => resetActiveClientForTests(null));

function finding(id: BriefingFindingId, tone: BriefingFinding["tone"], numerator: number, denominator: number): BriefingFinding {
  return {
    id,
    spokeId: "ecommerce",
    tab: "MAP",
    label: id,
    percent: `${((100 * numerator) / denominator).toFixed(1)}%`,
    ratio: `${numerator} of ${denominator}`,
    color: "var(--danger-red)",
    tone,
    pie: null,
    tip: null,
    explainer: "",
    numerator,
    denominator,
    partial: null,
    loading: false,
  };
}

const input = (f: BriefingFinding): FixListInput => ({ finding: f, action: `Fix ${f.id}.`, stored: true });

/** MAP touches the most listings, so it leads whenever it is Critical. */
const FINDINGS = [
  finding("buy_box", "danger", 60, 1000),
  finding("map_leakage", "danger", 200, 1000),
  finding("splintered_bundles", "warning", 80, 1000),
];

/** A client key with this seller type, from the settings files. */
function clientWith(sellerType: string): string {
  const key = listClientKeys().find((k) => getClientSettings(k).seller_type === sellerType);
  assert.ok(key, `a client with seller_type ${sellerType}`);
  return key;
}

test("the seller-model rule moves only a Critical MAP item, only for a partner-led brand", () => {
  assert.equal(sellerModelSeverity("map_leakage", "critical", true), "at_risk");
  assert.equal(sellerModelSeverity("map_leakage", "critical", false), "critical");
  assert.equal(sellerModelSeverity("map_leakage", "at_risk", true), "at_risk");
  assert.equal(sellerModelSeverity("buy_box", "critical", true), "critical");
  assert.equal(sellerModelSeverity("out_of_stock", "critical", true), "critical");
});

test("partner-led (seller_type partner_led): MAP shows and ranks At risk, after the Critical items", () => {
  resetActiveClientForTests(clientWith("partner_led"));
  assert.equal(partnerLedClient(), true);
  const rows = rankFixList(FINDINGS.map(input));
  assert.deepEqual(rows.map((row) => [row.finding.id, row.statusLabel]), [
    ["buy_box", "Critical"],
    ["map_leakage", "At risk"],
    ["splintered_bundles", "At risk"],
  ]);
  const plan = buildPlan({ findings: FINDINGS, signals: [], sources: [] });
  const map = plan.find((item) => item.id === "finding:map_leakage")!;
  assert.equal(map.tone, "warning");
  assert.equal(map.statusLabel, "At risk");
  assert.equal(map.inputs.severity, "at_risk");
  assert.ok(map.rank > plan.find((item) => item.id === "finding:buy_box")!.rank);
});

test("brand-led (seller_type brand_led): MAP stays Critical and leads on reach", () => {
  resetActiveClientForTests(clientWith("brand_led"));
  assert.equal(partnerLedClient(), false);
  const rows = rankFixList(FINDINGS.map(input));
  assert.deepEqual(rows.map((row) => [row.finding.id, row.statusLabel]), [
    ["map_leakage", "Critical"],
    ["buy_box", "Critical"],
    ["splintered_bundles", "At risk"],
  ]);
  const plan = buildPlan({ findings: FINDINGS, signals: [], sources: [] });
  const map = plan.find((item) => item.id === "finding:map_leakage")!;
  assert.equal(map.tone, "danger");
  assert.equal(map.statusLabel, "Critical");
  assert.equal(map.rank, 1);
});

test("both rule texts state the MAP exception in one plain sentence", () => {
  assert.equal(MAP_SEVERITY_SENTENCE, "Prices below MAP rank as At risk, not Critical, for a brand that sells mainly through partners.");
  assert.ok(FIX_LIST_PRIORITY_RULE.includes(MAP_SEVERITY_SENTENCE));
  assert.ok(PRIORITIES_DESC.includes(MAP_SEVERITY_SENTENCE));
  assert.doesNotMatch(MAP_SEVERITY_SENTENCE, /—|n't/);
});
