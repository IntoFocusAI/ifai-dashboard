import type { HubSlot, HubSlotChart, HubSlotFeed, HubSlotRole, NodeStatus, PriorityItem } from "@/lib/canvas-sdk/types";
import { strongestCategory } from "@/lib/ai-search/canvas-surfaces";
import { categoryBattles } from "@/lib/ai-search/competitors";
import { BRANDED_RATE_BANDS, pct, summarizeRun, UNBRANDED_RATE_BANDS } from "@/lib/ai-search/summary";
import type { AiSearchRead } from "@/lib/ai-search/types";
import { categoryLabel } from "@/lib/ai-search/run-metrics";
import { findabilityWidgetCopy, type FindabilityRead } from "@/lib/findability/copy";
import { EXACT_PAGE_SHARE_BANDS, outcomeSharePct } from "@/lib/findability/lead";
import { countFindability } from "@/lib/findability/outcomes";
import { formatInt } from "@/lib/fender-canvas/format";
import type { SuppressionDetail } from "@/lib/fender-canvas/portfolio-retail";
import type { RetailReading } from "@/lib/fender-canvas/portfolio-retail";
import { brandName, brandSite } from "@/lib/brand-copy";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { formatLastCheckDay } from "@/lib/fender-canvas/canvas-reads";
import { formatCheckedAt } from "@/lib/fender-canvas/featured-offer-copy";
import {
  cardGapCandidate,
  gapSlot,
  opportunityCandidates,
  opportunitySlot,
  pickGap,
  pickOpportunity,
  planGapCandidates,
  planReach,
} from "@/lib/fender-canvas/hub-slot-picks";
import { isPlanPending } from "@/lib/fender-canvas/plan-settled";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";

export type SuppressedSlotRead = RetailReading<SuppressionDetail | null> | "loading" | "error";

export type HubSlotInput = {
  suppressed: SuppressedSlotRead;
  ai: AiSearchRead;
  findability: FindabilityRead;
  missingSpecPages: number | null;
  phaseOneValue: string;
  phaseOneDetail: string;
  /** Priorities' queue, in the one central order: position 1 is the first move. */
  commandItems: PriorityItem[];
  /** The one central plan, every item ranked (gap and dollar picks). Null on first paint. */
  plan?: readonly PlanItem[] | null;
  /** The analyst estimates, AI lines joined from the date-pill window. Null while they read. */
  estimates?: ClientEstimates | null;
  /** True while the analyst estimates read is still loading (a failed read is settled). */
  estimatesLoading?: boolean;
};

/** A queue item with its place in the central order (1 = do this first). */
type RankedItem = { item: PriorityItem; rank: number };

const ROLE_LABEL: Record<HubSlotRole, string> = {
  gap: "Performance gap",
  opportunity: "Opportunity",
  action: "Next action",
};

export function hubSlotRoleLabel(role: HubSlotRole): string {
  return ROLE_LABEL[role];
}

function statusWord(tone: NodeStatus): string {
  if (tone === "danger") return "Needs attention";
  if (tone === "warning") return "Watch";
  if (tone === "success") return "Ahead";
  return "Recorded";
}

function share(
  part: number,
  total: number,
  partLabel: string,
  restLabel: string,
  unit?: string,
): HubSlotChart | null {
  if (!Number.isInteger(part) || !Number.isInteger(total)) return null;
  if (total <= 0 || part < 0 || part > total) return null;
  return unit ? { part, total, partLabel, restLabel, unit } : { part, total, partLabel, restLabel };
}

function slot(input: Omit<HubSlot, "statusWord">): HubSlot {
  return { ...input, statusWord: statusWord(input.tone) };
}

/**
 * A bubble's action card: the bubble's best-ranked item in the central order, with its rank as
 * the figure, so the card, Priorities, and Action Items name the same item at the same number.
 * An item with no grade (Recommended) reads neutral, never green.
 */
function actionSlot(ranked: RankedItem | undefined, fallback: HubSlot): HubSlot {
  if (!ranked) return fallback;
  const { item, rank } = ranked;
  const tone: NodeStatus =
    item.severity === "critical" ? "danger" : item.severity === "high" ? "warning" : "neutral";
  return slot({
    role: "action",
    figure: `#${rank}`,
    label: item.title,
    detail: item.why,
    note: `Rank ${rank} on Action Items. Opens the evidence for this action.`,
    tone,
    chart: null,
    spokeId: item.spokeId ?? fallback.spokeId,
    subTab: item.subTab ?? fallback.subTab,
  });
}

/** The bubble's best-ranked item, with its rank. */
function firstFor(items: PriorityItem[], spokeId: string): RankedItem | undefined {
  const index = items.findIndex((item) => item.spokeId === spokeId);
  return index >= 0 ? { item: items[index]!, rank: index + 1 } : undefined;
}

/** The first move: position 1 of the central order. */
export function firstMove(items: PriorityItem[]): RankedItem | undefined {
  return items[0] ? { item: items[0], rank: 1 } : undefined;
}

function retailPair(reading: SuppressedSlotRead): [HubSlot, HubSlot] {
  const base = {
    spokeId: "ecommerce",
    subTab: "Suppressed Listings",
  };
  if (reading === "loading" || reading === "error") {
    const failed = reading === "error";
    const gap = slot({
      role: "gap",
      figure: failed ? "Unavailable" : "Loading",
      label: "Suppressed listings",
      detail: failed ? "The retail read did not succeed." : "",
      note: "",
      tone: "warning",
      chart: null,
      ...base,
    });
    const opportunity = slot({
      role: "opportunity",
      figure: failed ? "Unavailable" : "Loading",
      label: "Listings outside this gap",
      detail: "The same retail read supplies this count.",
      note: "",
      tone: "neutral",
      chart: null,
      ...base,
    });
    return [gap, opportunity];
  }

  const count = reading.issueCount;
  const population = reading.detail?.population ?? null;
  const label = reading.headlineLabel ?? "Suppressed listings";
  if (count == null) {
    const gap = slot({
      role: "gap",
      figure: "Not stored",
      label,
      detail: reading.missingMessage ?? "This retail read has no suppressed-listing count.",
      note: "Live retail read.",
      tone: "warning",
      chart: null,
      ...base,
    });
    const opportunity = slot({
      role: "opportunity",
      figure: "Not stored",
      label: "Listings outside this gap",
      detail: "The monitored population is not in this read.",
      note: "Live retail read.",
      tone: "neutral",
      chart: null,
      ...base,
    });
    return [gap, opportunity];
  }

  const chart =
    population != null && population >= count
      ? share(count, population, "Suppressed", "Not suppressed")
      : null;
  const outside = chart ? population! - count : null;
  const gap = slot({
    role: "gap",
    figure: formatInt(count),
    label,
    detail: chart
      ? `${formatInt(count)} of ${formatInt(population!)} monitored listings`
      : (reading.missingMessage ?? "The monitored population for this count is not in this read."),
    note: reading.missingMessage ?? "Live retail read.",
    tone: count > 0 ? "danger" : "success",
    chart,
    ...base,
  });
  const opportunity = slot({
    role: "opportunity",
    figure: outside == null ? "Not stored" : formatInt(outside),
    label: "Listings outside this gap",
    detail:
      outside == null
        ? "The monitored population is not in this read."
        : `${formatInt(outside)} of ${formatInt(population!)} monitored listings`,
    note: "Same monitored population as the gap.",
    tone: outside == null ? "neutral" : outside > 0 ? "success" : "warning",
    chart:
      outside == null ? null : share(outside, population!, "Outside the gap", "Inside the gap"),
    ...base,
  });
  return [gap, opportunity];
}

function rateSlot(
  role: HubSlotRole,
  label: string,
  wins: number,
  resolved: number,
  note: string,
  spokeId: string,
  subTab: string,
): HubSlot {
  if (resolved <= 0) {
    return slot({
      role,
      figure: "No resolved answers",
      label,
      detail: "This run has no resolved answers for this question.",
      note,
      tone: "neutral",
      chart: null,
      spokeId,
      subTab,
    });
  }
  const missed = resolved - wins;
  const focus = role === "gap" ? missed : wins;
  const tone: NodeStatus =
    role === "gap"
      ? missed / resolved >= 0.5
        ? "danger"
        : missed > 0
          ? "warning"
          : "success"
      : wins / resolved >= 0.75
        ? "success"
        : "warning";
  return slot({
    role,
    figure: pct(focus, resolved),
    label,
    detail:
      role === "gap"
        ? `${brandName()} led ${formatInt(wins)} of ${formatInt(resolved)} (${pct(wins, resolved)}). This gap is the other ${formatInt(missed)}.`
        : `${brandName()} led ${formatInt(wins)} of ${formatInt(resolved)} resolved answers.`,
    note,
    tone,
    chart: share(
      focus,
      resolved,
      role === "gap" ? `${brandName()} did not lead` : `${brandName()} led`,
      role === "gap" ? `${brandName()} led` : `${brandName()} did not lead`,
      "answers",
    ),
    spokeId,
    subTab,
  });
}

function aiPair(ai: AiSearchRead): [HubSlot, HubSlot] {
  if (ai.phase !== "ready") {
    const [figure, detail] =
      ai.phase === "loading"
        ? ["Loading", ""]
        : ai.phase === "error"
          ? ["Unavailable", "The published AI run did not load."]
          : ["No run", "No AI run has been published."];
    const make = (role: HubSlotRole, label: string): HubSlot =>
      slot({
        role,
        figure,
        label,
        detail,
        note: "Published AI run.",
        tone: "neutral",
        chart: null,
        spokeId: "aeo",
        subTab: "Run Summary",
      });
    return [make("gap", `Unbranded answers ${brandName()} did not lead`), make("opportunity", "Branded Consideration")];
  }
  const summary = summarizeRun(ai.snapshot);
  const note = `Published run · ${summary.completedAt}`;
  // Each card takes its tone from its own role's wins share: the gap card from the unbranded bands, Branded Consideration from the branded bands.
  const bandToneFor = (wins: number, resolved: number, bands: { redBelow: number; greenAbove: number }): NodeStatus | null => {
    if (resolved <= 0) return null;
    const pct = (100 * wins) / resolved;
    return pct < bands.redBelow ? "danger" : pct > bands.greenAbove ? "success" : "warning";
  };
  const withBand = (card: HubSlot, tone: NodeStatus | null): HubSlot =>
    tone && card.tone !== "neutral" ? { ...card, tone } : card;
  const { unbranded, branded } = summary.roles;
  return [
    withBand(
      rateSlot(
        "gap",
        `Unbranded answers ${brandName()} did not lead`,
        unbranded.fenderWins,
        unbranded.resolved,
        note,
        "aeo",
        "Run Summary",
      ),
      bandToneFor(unbranded.fenderWins, unbranded.resolved, UNBRANDED_RATE_BANDS),
    ),
    withBand(
      rateSlot(
        "opportunity",
        "Branded Consideration",
        branded.fenderWins,
        branded.resolved,
        note,
        "aeo",
        "Run Summary",
      ),
      bandToneFor(branded.fenderWins, branded.resolved, BRANDED_RATE_BANDS),
    ),
  ];
}

function findabilityPair(read: FindabilityRead): [HubSlot, HubSlot] {
  const base = { spokeId: "specs", subTab: "Findability" };
  if (read.phase !== "ready") {
    const figure = read.phase === "loading" ? "Loading" : "Unavailable";
    const detail =
      read.phase === "loading" ? "Official-page outcomes are loading." : "The official-page read did not load.";
    const make = (role: HubSlotRole, label: string): HubSlot =>
      slot({
        role,
        figure,
        label,
        detail,
        note: "Official-page read.",
        tone: "neutral",
        chart: null,
        ...base,
      });
    return [make("gap", "Listings not matched to an exact official page"), make("opportunity", "Listings matched to an exact official page")];
  }
  const counts = countFindability(read.rows);
  if (counts.total === 0) {
    const make = (role: HubSlotRole, label: string): HubSlot =>
      slot({
        role,
        figure: "No listings",
        label,
        detail: "This official-page read has no listings.",
        note: "Official-page read.",
        tone: "neutral",
        chart: null,
        ...base,
      });
    return [make("gap", "Listings not matched to an exact official page"), make("opportunity", "Listings matched to an exact official page")];
  }
  const exact = counts.exact_official_product;
  const other = counts.total - exact;
  const sharePct = outcomeSharePct(counts, "exact_official_product") ?? 0;
  const tone: NodeStatus =
    sharePct < EXACT_PAGE_SHARE_BANDS.redBelow
      ? "danger"
      : sharePct > EXACT_PAGE_SHARE_BANDS.greenAbove
        ? "success"
        : "warning";
  return [
    slot({
      role: "gap",
      figure: formatInt(other),
      label: "Listings not matched to an exact official page",
      detail: `${formatInt(other)} of ${formatInt(counts.total)} listings in the official-page read`,
      note: "A family page is not an exact product page.",
      tone,
      chart: share(other, counts.total, "Not matched", "Matched"),
      ...base,
    }),
    slot({
      role: "opportunity",
      figure: formatInt(exact),
      label: "Listings matched to an exact official page",
      detail: findabilityWidgetCopy(read).detail,
      note: "Official-page read. A family page is not an exact page.",
      tone,
      chart: share(exact, counts.total, "Matched", "Not matched"),
      ...base,
    }),
  ];
}

function competitorPair(ai: AiSearchRead): [HubSlot, HubSlot] {
  const [pendingGap, pendingLead] = aiPair(ai);
  if (ai.phase !== "ready") {
    return [
      { ...pendingGap, spokeId: "competitors", subTab: "Category Battlecards", label: `Category answers ${brandName()} did not lead` },
      { ...pendingLead, spokeId: "competitors", subTab: "Category Battlecards", label: "Strongest category lead" },
    ];
  }
  const summary = summarizeRun(ai.snapshot);
  const note = `Published run · ${summary.completedAt}. Unbranded Discovery only.`;
  const battles = categoryBattles(ai.snapshot.calls);
  const gapBattle = summary.largestGap;
  const lead = strongestCategory(battles);
  const gap = gapBattle
    ? rateSlot(
        "gap",
        `${categoryLabel(gapBattle.category)} answers ${brandName()} did not lead`,
        gapBattle.fenderWins,
        gapBattle.resolved,
        note,
        "competitors",
        "Category Battlecards",
      )
    : slot({
        role: "gap",
        figure: "No gap",
        label: `Category answers ${brandName()} did not lead`,
        detail: "No category gap in this run.",
        note,
        tone: "neutral",
        chart: null,
        spokeId: "competitors",
        subTab: "Category Battlecards",
      });
  const opportunity = lead
    ? rateSlot(
        "opportunity",
        `${categoryLabel(lead.category)} lead`,
        lead.fenderWins,
        lead.resolved,
        note,
        "competitors",
        "Category Battlecards",
      )
    : slot({
        role: "opportunity",
        figure: "No resolved answers",
        label: "Strongest category lead",
        detail: "No category in this run has a resolved answer.",
        note,
        tone: "neutral",
        chart: null,
        spokeId: "competitors",
        subTab: "Category Battlecards",
      });
  return [gap, opportunity];
}

/** The first-paint queue's spec item; the central list names its own items. */
const SPEC_BLOCK_ITEM_ID = "schema-coverage";

function specAction(input: HubSlotInput, fallback: HubSlot): HubSlot {
  const ranked = firstFor(input.commandItems, "specs");
  if (ranked && ranked.item.id !== SPEC_BLOCK_ITEM_ID) return actionSlot(ranked, fallback);
  const fromQueue = actionSlot(ranked, fallback);
  return {
    ...fromQueue,
    label: input.missingSpecPages == null ? fromQueue.label : `${brandSite()} pages with no spec block`,
    detail:
      input.missingSpecPages == null
        ? fromQueue.detail
        : `${formatInt(input.missingSpecPages)} ${brandSite()} product pages carry no machine-readable specs.`,
    figure: input.missingSpecPages == null ? "Open" : formatInt(input.missingSpecPages),
    note: "Opens Brand-Site Specs.",
    chart: null,
    subTab: "Brand-Site Specs",
    spokeId: "specs",
  };
}

/** The AI bubble's action stays on that bubble. A retail queue item never borrows the AI percentage. */
function aiBubbleAction(input: HubSlotInput, aiGap: HubSlot): HubSlot {
  const fallback = slot({
    role: "action",
    figure: "Open",
    label: "Review the published run",
    detail: aiGap.detail,
    note: "Opens Run Summary.",
    tone: aiGap.tone,
    chart: null,
    spokeId: "aeo",
    subTab: "Run Summary",
  });
  const ranked = firstFor(input.commandItems, "aeo");
  if (ranked) return actionSlot(ranked, fallback);
  const missed = aiGap.chart?.part;
  if (missed == null) return fallback;
  return slot({
    role: "action",
    figure: formatInt(missed),
    label: "Unbranded answers to review",
    detail: `${formatInt(missed)} unbranded answers are the gap above.`,
    note: "Opens Run Summary.",
    tone: aiGap.tone,
    chart: null,
    spokeId: "aeo",
    subTab: "Run Summary",
  });
}

function feed(bubbleId: string, title: string, slots: [HubSlot, HubSlot, HubSlot], tip: string): HubSlotFeed {
  return tip ? { bubbleId, title, slots, tip } : { bubbleId, title, slots };
}

/** One freshness or asterisk line per card, for the panel tooltip on the title. */
type Freshness = Record<HubSlotRole, string | null>;

function panelTip(lines: Freshness): string {
  return (["gap", "opportunity", "action"] as const)
    .flatMap((role) => (lines[role] ? [`${ROLE_LABEL[role]}: ${lines[role]}`] : []))
    .join("\n");
}

/** The parts as sentences, each ending in a full stop. Null when there are none. */
const joinLines = (...parts: Array<string | null | undefined>) =>
  parts
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => (/[.!?]$/.test(part.trim()) ? part.trim() : `${part.trim()}.`))
    .join(" ") || null;

/**
 * True while any input a card's pick depends on is still arriving: the plan (every read it ranks),
 * the estimates, and the AI slices that join once the AI answers and official-page reads land.
 * The map holds the cards until this clears, so each shows its final figure once (Worker 33.20).
 */
export function hubSlotInputsPending(input: HubSlotInput): { plan: boolean; estimates: boolean } {
  const plan = isPlanPending(input.plan);
  const slicesWait = !!input.estimates && input.ai.phase === "ready" && input.findability.phase === "loading";
  const aiLinesWait = input.estimates?.ai?.phase === "loading";
  return { plan, estimates: plan || !!input.estimatesLoading || slicesWait || !!aiLinesWait };
}

/** A card held until its pick is final: the existing loading form (figure, label, detail), no chart, no trail. */
function heldSlot(own: HubSlot): HubSlot {
  return slot({
    role: own.role,
    figure: "Loading",
    label: own.role === "opportunity" ? "Analyst estimate" : own.role === "action" ? "Next action" : "Performance gap",
    detail: "",
    note: "",
    tone: "neutral",
    chart: null,
    spokeId: own.spokeId,
    subTab: own.subTab,
  });
}

/**
 * Three slots for each of the four data bubbles (decision 126). The gap and the opportunity are
 * picked from the bubble's own plan items and estimate lines (hub-slot-picks.ts); a bubble with
 * none keeps its own live card. The action is the bubble's best-ranked item.
 */
export function buildHubSlots(input: HubSlotInput): Record<string, HubSlotFeed> {
  const [retailGap, retailOutside] = retailPair(input.suppressed);
  const [aiGap, aiLead] = aiPair(input.ai);
  const [pagesGap, exactPages] = findabilityPair(input.findability);
  const [categoryGap, categoryLead] = competitorPair(input.ai);
  const openAction = slot({
    role: "action",
    figure: "Open",
    label: "No priority is stored for this bubble",
    detail: "Action Items still lists the current queue.",
    note: "Opens Action Items.",
    tone: "neutral",
    chart: null,
    spokeId: "suggestions",
    subTab: "Urgent Interventions",
  });
  const retailAction = actionSlot(firstFor(input.commandItems, "ecommerce") ?? firstMove(input.commandItems), openAction);
  const aiAction = aiBubbleAction(input, aiGap);
  const radarAction = actionSlot(firstFor(input.commandItems, "competitors"), {
    ...openAction,
    spokeId: "competitors",
    subTab: "Category Battlecards",
    label: "Open Category Battlecards",
    detail: "Unbranded Discovery only.",
  });

  const plan = input.plan ?? [];
  const est = input.estimates ?? null;
  const pending = hubSlotInputsPending(input);
  const reach = planReach(plan);
  const aiFresh = input.ai.phase === "ready" ? `AI answers, latest run ${summarizeRun(input.ai.snapshot).completedAt}.` : null;
  const checked =
    input.suppressed !== "loading" && input.suppressed !== "error" ? formatCheckedAt(input.suppressed.detail?.counts.newestCheckedAt) : null;
  const listingFresh = checked ? `Listings, newest check ${checked}.` : null;
  const estDay = est ? formatLastCheckDay(est.dataAsOf) : null;
  const estFresh = estDay ? `Analyst estimate, sales data as of ${estDay}.` : null;
  const freshFor = (unit: string) => (unit === "answers" ? aiFresh : listingFresh);

  /** The bubble's three cards: its picked gap and dollar figure, or its own cards when it has none. */
  const bubble = (bubbleId: string, title: string, spokeId: string, own: [HubSlot, HubSlot, HubSlot], ownFresh: Freshness): HubSlotFeed => {
    const [ownGap, ownOpportunity, action] = own;
    const card = cardGapCandidate(ownGap, reach);
    const gapPick = pickGap([...planGapCandidates(plan, spokeId), ...(card ? [card] : [])]);
    const dollarPick = pickOpportunity(opportunityCandidates(plan, est, spokeId));
    const fresh: Freshness = {
      gap: gapPick ? joinLines(freshFor(gapPick.unit), gapPick.partialTip) : ownFresh.gap,
      opportunity: dollarPick ? joinLines(dollarPick.rangeTip, estFresh, dollarPick.asteriskTip) : ownFresh.opportunity,
      action: ownFresh.action,
    };
    const gap = pending.plan ? heldSlot(ownGap) : gapPick ? gapSlot(gapPick, statusWord) : ownGap;
    const opportunity = pending.estimates ? heldSlot(ownOpportunity) : dollarPick ? opportunitySlot(dollarPick) : ownOpportunity;
    return feed(bubbleId, title, [gap, opportunity, pending.plan ? heldSlot(action) : action], panelTip(fresh));
  };

  const listings: Freshness = { gap: listingFresh, opportunity: listingFresh, action: listingFresh };
  const answers: Freshness = { gap: aiFresh, opportunity: aiFresh, action: aiFresh };
  return {
    "spoke-retail": bubble("spoke-retail", "Catalog Health", "ecommerce", [retailGap, retailOutside, retailAction], listings),
    "spoke-aeo": bubble("spoke-aeo", "AI Search Visibility", "aeo", [aiGap, aiLead, aiAction], answers),
    "spoke-specs": bubble("spoke-specs", "AI Readiness", "specs", [pagesGap, exactPages, specAction(input, openAction)], {
      ...listings,
      gap: null,
      opportunity: null,
    }),
    "spoke-competitors": bubble("spoke-competitors", "Competitive Radar", "competitors", [categoryGap, categoryLead, radarAction], answers),
  };
}

/** Each data bubble and the spoke its plan items and estimate lines belong to. */
const BUBBLE_SPOKE: Record<string, string> = {
  "spoke-retail": "ecommerce",
  "spoke-aeo": "aeo",
  "spoke-specs": "specs",
  "spoke-competitors": "competitors",
};

/** The tooltip line for one role from a bubble feed's panel tip. */
const tipLine = (feed: HubSlotFeed | undefined, role: HubSlotRole) =>
  feed?.tip?.split("\n").find((line) => line.startsWith(`${ROLE_LABEL[role]}:`)) ?? null;

/**
 * ST-01 layout spike: the rest-state column's stand-in cards. The X-22 rules run across the four
 * data bubbles instead of within one: the worst gap (status, then reach on the common base), the
 * largest monthly analyst-estimate figure, and position 1 of the central order. Each card is the
 * winning bubble's own card, so a figure reads the same at rest and on hover.
 */
export function buildHubToday(input: HubSlotInput, feeds: Record<string, HubSlotFeed> = buildHubSlots(input)): HubSlotFeed {
  const plan = input.plan ?? [];
  const est = input.estimates ?? null;
  const reach = planReach(plan);
  const ids = Object.keys(BUBBLE_SPOKE).filter((id) => feeds[id]);
  const gapOf = (id: string) => {
    const card = cardGapCandidate(feeds[id]!.slots[0], reach);
    return pickGap([...planGapCandidates(plan, BUBBLE_SPOKE[id]!), ...(card ? [card] : [])]);
  };
  const gaps = ids.map((id) => ({ id, pick: gapOf(id) })).filter((g) => g.pick);
  const gapWinner = pickGap(gaps.map((g) => g.pick!));
  const gapId = gaps.find((g) => g.pick === gapWinner)?.id ?? ids[0]!;
  const dollars = ids
    .map((id) => ({ id, pick: pickOpportunity(opportunityCandidates(plan, est, BUBBLE_SPOKE[id]!)) }))
    .filter((d) => d.pick);
  const dollarWinner = pickOpportunity(dollars.map((d) => d.pick!));
  const dollarId = dollars.find((d) => d.pick === dollarWinner)?.id ?? ids[0]!;
  const fallbackAction = feeds[ids[0]!]!.slots[2];
  const action = hubSlotInputsPending(input).plan ? fallbackAction : actionSlot(firstMove(input.commandItems), fallbackAction);
  const tip = [tipLine(feeds[gapId], "gap"), tipLine(feeds[dollarId], "opportunity"), tipLine(feeds[ids[0]!], "action")]
    .filter(Boolean)
    .join("\n");
  return feed("hub-today", "Summary Today", [feeds[gapId]!.slots[0], feeds[dollarId]!.slots[1], action], tip);
}
