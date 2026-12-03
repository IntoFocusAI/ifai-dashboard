// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/priority-trail.test.ts
//
// FDD X-11: a Priorities card's monthly dollar opens the trail of the same estimate its Action
// Items row opens, a month: the trail's middle figure is the card's figure (decision 149), with the
// same inputs, sources and coverage, and the formula saying the yearly figure is divided by 12.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buyBoxForPeriod } from "../lib/estimates/buy-box.ts";
import { buildClientEstimates } from "../lib/estimates/live-inputs.ts";
import { perMonth } from "../lib/estimates/monthly.ts";
import { DEFAULT_PERIOD_DAYS } from "../lib/estimates/period.ts";
import type { EstimateResult } from "../lib/estimates/types.ts";
import { FIX_ROW_LINES, fixRowMonthly } from "../lib/fender-canvas/action-items-fix-list.ts";
import { priorityFromPlan } from "../lib/fender-canvas/command-center-from-live.ts";
import { formatMoneyShort } from "../lib/fender-canvas/format.ts";
import { monthlyFigure, rankReason, type RankInputs } from "../lib/fender-canvas/priority-rank.ts";
import { priorityTrail } from "../lib/fender-canvas/priority-trail.ts";
import type { PlanItem } from "../lib/fender-canvas/roadmap-plan.ts";
import { loadEstimatesFixture } from "./fixtures/estimates/load.ts";

const CLIENTS = ["fender", "ledlenser"] as const;

function estimatesFor(client: (typeof CLIENTS)[number]) {
  const fx = loadEstimatesFixture(client);
  return buildClientEstimates(fx.listings, { rankCategory: fx.rankCategory, dataAsOf: fx.readOn });
}

function inputs(monthly: number | null, extra: Partial<RankInputs> = {}): RankInputs {
  return { affected: 10, base: 20, unit: "listings", monthly, effort: "S", dependsOn: [], tier: "action", ...extra };
}

/** Enough of a plan item for a Priorities card. */
function planItem(id: string, rank: RankInputs, slice: EstimateResult | null = null): PlanItem {
  return {
    id,
    title: "Fix it",
    reason: rankReason(rank),
    label: "Label",
    ratio: "10 of 20",
    partial: null,
    count: null,
    tone: "danger",
    open: { spokeId: "ecommerce", tab: "Tab" },
    inputs: rank,
    slice,
  } as unknown as PlanItem;
}

for (const client of CLIENTS) {
  const est = estimatesFor(client);

  test(`${client}: each priced fix row's Priorities trail is its monthly figure, with the same inputs`, () => {
    let priced = 0;
    for (const id of Object.keys(FIX_ROW_LINES)) {
      const monthly = fixRowMonthly(id, est);
      const trail = priorityTrail({ id, inputs: inputs(monthly) }, est);
      if (monthly == null) {
        assert.equal(trail, null, `${id}: no dollar, no trail`);
        continue;
      }
      assert.ok(trail, `${id}: a priced row opens a trail`);
      priced += 1;
      assert.equal(trail.status, "estimated");
      assert.equal(trail.label, "analyst estimate", `${id} keeps the label`);
      // The middle-figure rule: the trail's figure is the card's figure.
      assert.equal(formatMoneyShort(trail.range!.mid), formatMoneyShort(monthly), `${id}: trail mid = card figure`);
      assert.ok(trail.range!.low <= trail.range!.mid && trail.range!.mid <= trail.range!.high, `${id}: range holds the mid`);
      if (FIX_ROW_LINES[id] === "buy_box") {
        // The Buy Box figure is already the 30-day figure Priorities shows.
        assert.equal(trail, buyBoxForPeriod(est, DEFAULT_PERIOD_DAYS));
        continue;
      }
      assert.equal(trail.lineId, FIX_ROW_LINES[id], `${id}: same line as its Action Items row`);
      assert.match(trail.trail.formula, /^The yearly figure divided by 12\. /, `${id}: the formula says so`);
      assert.match(trail.trail.title, /, a month$/, id);
      assert.doesNotMatch(trail.trail.means, /in a year/, `${id}: the meaning reads a month`);
      const line = est.lines.find((entry) => entry.lineId === FIX_ROW_LINES[id])!;
      assert.deepEqual(trail.trail.inputs, line.trail.inputs, `${id}: same inputs`);
      assert.deepEqual(trail.trail.coverage, line.trail.coverage, `${id}: same coverage`);
      assert.deepEqual(trail.trail.sources, line.trail.sources, `${id}: same sources`);
    }
    assert.ok(priced >= 3, `${client}: at least three priced rows (${priced})`);
  });

  test(`${client}: the Priorities card's dollar carries its trail; no estimates read, no trail`, () => {
    const id = Object.keys(FIX_ROW_LINES).find((key) => FIX_ROW_LINES[key] !== "buy_box" && fixRowMonthly(key, est) != null)!;
    const rank = inputs(fixRowMonthly(id, est));
    const card = priorityFromPlan(planItem(id, rank), est);
    const text = monthlyFigure(rank)!.text;
    assert.ok(card.why.includes(text), "the reason shows the dollar");
    assert.equal(card.whyFigure?.text, text);
    assert.equal(card.whyFigure?.rangeTip, null, "a yearly line keeps its range in the trail");
    assert.equal(card.whyFigure?.trail?.lineId, FIX_ROW_LINES[id]);
    assert.equal(priorityFromPlan(planItem(id, rank)).whyFigure, undefined, "before the estimates read the dollar stays plain");
    assert.equal(priorityFromPlan(planItem("own:wording", inputs(null)), est).whyFigure, undefined, "no dollar, no figure");
  });
}

test("an AI slice's Priorities trail is the slice a month, keeping its range tip and placeholder asterisk", () => {
  const est = estimatesFor("fender");
  const line = est.lines.find((entry) => entry.status === "estimated" && entry.range)!;
  const slice: EstimateResult = { ...line, lineId: "ai_actuation", rangeOnly: true, asterisk: true };
  const monthly = slice.range!.mid / 12;
  const rank = inputs(monthly, { unit: "answers", monthlyRange: { low: slice.range!.low / 12, high: slice.range!.high / 12, asterisk: true } });
  const trail = priorityTrail({ id: "source:example.com", inputs: rank, slice }, est)!;
  assert.equal(trail.lineId, "ai_actuation");
  assert.equal(formatMoneyShort(trail.range!.mid), formatMoneyShort(monthly));
  assert.equal(trail.asterisk, true);
  assert.equal(trail.rangeOnly, true);
  const card = priorityFromPlan(planItem("source:example.com", rank, slice), null);
  assert.match(card.whyFigure!.rangeTip!, /^Range: /, "the slice keeps its range in the tooltip");
  assert.ok(card.whyFigure!.asteriskTip, "and its placeholder asterisk");
  assert.equal(card.whyFigure!.trail!.lineId, "ai_actuation", "a slice opens without the listing read");
  // A slice that is not priced opens nothing.
  assert.equal(priorityTrail({ id: "source:example.com", inputs: rank, slice: { ...slice, status: "not_available", range: null } }, est), null);
});

test("perMonth divides the range and the sales split by 12 and leaves a line with no range Not available*", () => {
  const est = estimatesFor("ledlenser");
  const line = est.lines.find((entry) => entry.status === "estimated" && entry.range)!;
  const monthly = perMonth(line);
  assert.equal(monthly.range!.mid, line.range!.mid / 12);
  assert.equal(monthly.range!.low, line.range!.low / 12);
  assert.equal(monthly.range!.high, line.range!.high / 12);
  for (const key of Object.keys(line.trail.salesSources) as Array<keyof typeof line.trail.salesSources>) {
    const yearly = line.trail.salesSources[key].estimate;
    assert.equal(monthly.trail.salesSources[key].estimate, yearly == null ? undefined : yearly / 12, key);
  }
  const none = perMonth({ ...line, status: "not_available", range: null });
  assert.equal(none.status, "not_available");
  assert.equal(none.range, null);
});
