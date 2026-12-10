/**
 * ST-01: the five stories of the Balanced map's story column (docs/st01-story-spec.md; decision
 * 224; Brian Magazu's answers of 8 Dec 2026). Summary at load; each data spoke's story on hover.
 * One figure lives in one story only and never repeats a visible map hero (spec section 3,
 * lib/story/no-repeat.ts). Pure: no reads, no client names (X-35).
 */

import { periodCategoryLeads } from "@/lib/ai-search/category-standing";
import { RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import { radarBubbleLead } from "@/lib/ai-search/radar-bubble";
import { engineLabel } from "@/lib/ai-search/run-metrics";
import { summarizeRun } from "@/lib/ai-search/summary";
import type { AiSearchRead } from "@/lib/ai-search/types";
import type { PriorityItem } from "@/lib/canvas-sdk/types";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import type { ListingContentSummary } from "@/lib/fender-canvas/listing-content";
import type { ActiveOfferSplit } from "@/lib/fender-canvas/offer-clarity";
import { RETAIL_OVERVIEW_TAB } from "@/lib/fender-canvas/portfolio-retail-display";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import type { RequiredFieldSummary } from "@/lib/findability/required-field-coverage";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";
import { storyActionSets } from "@/lib/story/actions";
import { spokeDollar, summaryDollar } from "@/lib/story/dollars";
import { aeoRows, aiState, categoryRow, NOT_AVAILABLE, nOfM, radarRows, row } from "@/lib/story/evidence";
import { aiCategoryCard, stockCard } from "@/lib/story/cards";
import { pickCard, radarCandidates, readinessCandidates, searchCandidates } from "@/lib/story/spoke-cards";
import { catalogHeadline, radarHeadline, readinessHeadline, searchHeadline, summaryHeadline, summaryPick } from "@/lib/story/headline";
import { repeatsHero } from "@/lib/story/no-repeat";
import { STORY_BUBBLE, type ConfirmedChange, type Stories, type Story, type StoryAction, type StoryCardCandidate, type StoryEvidence, type StoryId } from "@/lib/story/types";

export type StoryInput = {
  /** brandName(): "Fender", "Ledlenser". */
  brand: string;
  /** The brands the counts include, as words: "Fender and Squier". */
  brandFamily: string;
  /** brandSite(): "fender.com". */
  site: string;
  /** seller_type is exactly "brand_led": the Summary shows the Buy Box line only then. */
  buyBoxLine: boolean;
  ai: AiSearchRead;
  /** activeOfferSplit(bundle.m); "loading" before the bundle; null when not stored. */
  offers: ActiveOfferSplit | null | "loading";
  listingContent: ListingContentSummary | null | "loading";
  requiredFields: RequiredFieldSummary | null | "loading";
  /** The central plan; null on first paint. */
  plan: readonly PlanItem[] | null;
  planPending: boolean;
  /** Action Items in the central order: position 1 is the first move. */
  commandItems: PriorityItem[];
  estimates: ClientEstimates | null;
  estimatesLoading: boolean;
  /**
   * The map's hero texts: the main bubbles (always visible) and each data spoke's satellites
   * (visible on that spoke's hover), so an action's context line never repeats one.
   */
  heroes?: { main: string[]; satellites: Partial<Record<string, string[]>> };
  /**
   * Change alerts part 2 (not built yet): a confirmed change takes over its story's card. With
   * none, each spoke story shows its option A card (Brian Magazu, 10 Dec 2026).
   */
  changes?: Partial<Record<StoryId, ConfirmedChange>>;
};

/** A spoke story's candidates and the card it shows. */
function cardOf(input: StoryInput, id: StoryId, candidates: StoryCardCandidate[]) {
  return { candidates, card: pickCard(candidates, input.changes?.[id] ?? null) };
}

const HEADLINE_TIP =
  "Categories are the brand's product categories from its own questions. A category is compared once it has 10 or more resolved answers to shopping questions that name no brand, in the date pill's window. Rivals come only from what the answers recommend.";

function summary(input: StoryInput, eyebrow: string): Story {
  const { ai, brand } = input;
  const leads = ai.phase === "ready" ? periodCategoryLeads(ai.snapshot.calls) : [];
  const pick = summaryPick(leads);
  const state = aiState(ai);
  const evidence: StoryEvidence[] = [];
  if (pick.lost) evidence.push(categoryRow("summary-lost-named-first", pick.lost, brand));
  if (pick.won) evidence.push(categoryRow("summary-won-named-first", pick.won, brand));
  const offers = input.offers;
  const held = offers && offers !== "loading" ? offers.brand : null;
  // Brian Magazu, 9 Dec 2026: only a brand-led brand watches its own store's Buy Box.
  if (input.buyBoxLine) evidence.push(
    row(
      "summary-buy-box-holder",
      `${brand}'s own store holds the Buy Box`,
      offers === "loading" ? PENDING_FIGURE_WORD : offers && offers.active > 0 ? `${nOfM(held ?? 0, offers.active)} listings with an active offer` : NOT_AVAILABLE,
      { spokeId: "hub", subTab: "Briefing" },
    ),
  );
  return {
    id: "summary",
    name: "Summary",
    eyebrow,
    headline: state === PENDING_FIGURE_WORD ? state : summaryHeadline(pick, brand, ai.phase === "ready" && leads.some((lead) => lead.resolved > 0)),
    headlineTip: HEADLINE_TIP,
    evidence,
    card: aiCategoryCard(pick.lost ? "summary-lost-named-first" : "summary-won-named-first", pick.lost ?? pick.won, ai.phase === "ready" ? ai.snapshot.calls : [], brand, state),
    dollar: summaryDollar(input),
    ledger: true,
    actions: storyActionSets(input.commandItems, null),
    // The card reads rival-led answers, so its Why opens Competitor Wins (Worker 38.6 mockup, approved 9 Dec 2026).
    why: { label: "Why: Competitor Wins", open: { spokeId: "competitors", subTab: RADAR_TABS.wins } },
  };
}

function retail(input: StoryInput): Story {
  const open = { spokeId: "ecommerce", subTab: RETAIL_OVERVIEW_TAB };
  const item = input.plan?.find((p) => p.id === "signal:out_of_stock") ?? null;
  const count = item?.count;
  const oos = input.planPending
    ? PENDING_FIGURE_WORD
    : count && count.common
      ? `${nOfM(count.affected, count.common, count.partial)} monitored listings`
      : NOT_AVAILABLE;
  // Catalog Health shows its P1 total for every client, a missing line left out (Brian Magazu, 9 Dec 2026).
  const { dollar, largestLine } = spokeDollar(input, "catalog_health_total", true);
  return {
    id: "retail",
    name: "Catalog Health",
    // Its figures read Amazon and Keepa daily, not the AI engines (Worker 38.6 mockup, approved 9 Dec 2026).
    eyebrow: `${input.brandFamily} · Amazon · Keepa daily`,
    headline: dollar?.figure === PENDING_FIGURE_WORD ? PENDING_FIGURE_WORD : catalogHeadline(largestLine, input.brand),
    headlineTip: "The largest of Catalog Health's monthly analyst-estimate lines: out-of-stock days, a held-back Buy Box, or splintered listings.",
    evidence: [
      row("retail-out-of-stock", "Out of stock at least once in 12 months", oos, { spokeId: "ecommerce", subTab: item?.open.tab ?? "Out of Stock" }, {
        tone: item?.tone ?? "neutral",
        statusWord: item?.tone ? item.statusLabel : null,
      }),
      row("retail-price-match", "Suppressed listings with a price match", PENDING_FIGURE_WORD, { spokeId: "ecommerce", subTab: "Suppressed Listings" }, {
        live: "price-match",
        tip: "A store outside Amazon selling the same product at Amazon's reference price, the likely reason Amazon held back the Buy Box.",
      }),
    ],
    // The figures read on the page (the Out of Stock tab's rows and Keepa's daily stretches).
    card: stockCard("loading"),
    dollar,
    ledger: false,
    actions: storyActionSets(input.commandItems, "ecommerce"),
    why: { label: `Why: ${RETAIL_OVERVIEW_TAB}`, open },
  };
}

function specs(input: StoryInput, eyebrow: string): Story {
  const req = input.requiredFields;
  const content = input.listingContent;
  const partial = req && req !== "loading" ? req.judged < req.checked : false;
  const noList = req && req !== "loading" && req.noList.length ? `No required-field list yet for: ${req.noList.map((g) => g.label).join(", ")}.` : null;
  const { dollar, largestLine } = spokeDollar(input, "ai_readiness_total");
  return {
    id: "specs",
    name: "AI Readiness",
    eyebrow,
    headline: dollar?.figure === PENDING_FIGURE_WORD ? PENDING_FIGURE_WORD : readinessHeadline(largestLine, input.brand),
    headlineTip: "The weakest content area is AI Readiness's largest monthly analyst-estimate line: Amazon specs, A+ content, or Amazon bullets.",
    evidence: [
      row(
        "specs-required-fields",
        "Listings with every required field",
        req === "loading" ? PENDING_FIGURE_WORD : req && req.judged > 0 ? nOfM(req.complete, req.judged, partial) : NOT_AVAILABLE,
        { spokeId: "specs", subTab: "Amazon Specs" },
        { tip: partial ? `Judged ${nOfM(req && req !== "loading" ? req.judged : 0, req && req !== "loading" ? req.checked : 0)} Amazon-checked listings. ${noList ?? ""}`.trim() : null },
      ),
      row(
        "specs-aplus",
        "Listings with A+ content",
        content === "loading" ? PENDING_FIGURE_WORD : content && content.aplusLiveRead > 0 ? `${nOfM(content.aplusLivePresent, content.aplusLiveRead)} live Amazon pages read` : NOT_AVAILABLE,
        { spokeId: "specs", subTab: "A+ Matrix" },
      ),
    ],
    ...cardOf(input, "specs", readinessCandidates(req)),
    dollar,
    ledger: false,
    actions: storyActionSets(input.commandItems, "specs"),
    why: { label: "Why: Brand-Site Specs", open: { spokeId: "specs", subTab: "Brand-Site Specs" } },
  };
}

function aeo(input: StoryInput, eyebrow: string): Story {
  const { rows, topClass } = aeoRows(input.ai);
  const state = aiState(input.ai);
  const { dollar } = spokeDollar(input, "ai_search_total");
  return {
    id: "aeo",
    name: "AI Search Visibility",
    eyebrow,
    headline: state === PENDING_FIGURE_WORD ? state : (searchHeadline(topClass, input.brand, input.site) ?? `AI learns about ${input.brand} from many kinds of sites.`),
    headlineTip: "The site type with the most cited links in shopping answers, in the date pill's window.",
    evidence: rows,
    ...cardOf(input, "aeo", searchCandidates(input.ai)),
    dollar,
    ledger: false,
    actions: storyActionSets(input.commandItems, "aeo"),
    why: { label: "Why: Citation Ecosystem", open: { spokeId: "aeo", subTab: "Citation Ecosystem" } },
  };
}

function competitors(input: StoryInput, eyebrow: string): Story {
  const ai = input.ai;
  const bubbleLead = ai.phase === "ready" ? radarBubbleLead(ai.snapshot.calls) : null;
  const { rows, rival, guides } = radarRows(ai, ai.phase === "ready" && !bubbleLead);
  const state = aiState(ai);
  // Option B leaves out the categories the Summary story owns.
  const pick = summaryPick(ai.phase === "ready" ? periodCategoryLeads(ai.snapshot.calls) : []);
  const owned = [pick.lost?.key, pick.won?.key].filter((key): key is string => Boolean(key));
  return {
    id: "competitors",
    name: "Competitive Radar",
    eyebrow,
    headline: state === PENDING_FIGURE_WORD ? state : radarHeadline(rival, input.brand, guides),
    headlineTip: "The rival AI recommends most often in answers to shopping questions that name no brand, in the date pill's window.",
    evidence: rows,
    ...cardOf(input, "competitors", radarCandidates(ai, input.brand, owned)),
    // Brian Magazu, 8 Dec 2026: no dollar card on the Radar story for now; the outreach slice's range is
    // too wide to show. Its trail and range stay on Roadmap and the AI Search tabs.
    dollar: null,
    ledger: false,
    actions: storyActionSets(input.commandItems, "competitors"),
    why: { label: "Why: Competitor Wins", open: { spokeId: "competitors", subTab: "Competitor Wins" } },
  };
}

/** The engines that answered in the window, A to Z. */
export function storyEngines(ai: AiSearchRead): string[] {
  const tallies = ai.phase === "ready" ? summarizeRun(ai.snapshot).engines : [];
  return [...new Set(tallies.filter((t) => t.answered > 0).map((t) => engineLabel(t.key)))].sort();
}

/** The eyebrow's noun: "AI engines", or the group the Engines switch narrowed the story to (draft wording, Brian Magazu to approve). */
export function engineGroupWords(ai: AiSearchRead): string {
  const choice = ai.phase === "ready" ? ai.snapshot.engineScope?.choice : undefined;
  return choice === "search" ? "search engines" : choice === "api" ? "API engines" : "AI engines";
}

/** The eyebrow: the brand word and how many AI engines answered (named in its tooltip). The date pill is the only period label. */
export function storyEyebrow(input: Pick<StoryInput, "brandFamily" | "ai">): string {
  const engines = storyEngines(input.ai);
  if (!engines.length) return input.brandFamily;
  return `${input.brandFamily} · ${engines.length === 1 ? engines[0] : `${engines.length} ${engineGroupWords(input.ai)}`}`;
}

/** The heroes a story sits beside: the main bubbles, plus the hovered spoke's satellites. */
export function visibleHeroes(input: Pick<StoryInput, "heroes">, id: StoryId): string[] {
  const main = input.heroes?.main ?? [];
  if (id === "summary") return main;
  return [...main, ...(input.heroes?.satellites[STORY_BUBBLE[id]] ?? [])];
}

const countOf = (text: string) => /([\d,]+)\*? of ([\d,]+)/.exec(text);

/**
 * An action whose context line repeats a figure keeps its title only (spec section 3): a visible
 * hero's share, an evidence row's N of M anywhere in the column, or the same count N in this story.
 */
function withoutRepeats(story: Story, heroes: string[], allEvidence: string[]): Story {
  const own = story.evidence.map((e) => countOf(e.figure)?.[1]).filter(Boolean);
  const anywhere = new Set(allEvidence.map((f) => countOf(f)?.[0]?.replace("*", "")).filter(Boolean));
  const repeats = (context: string) => {
    const m = countOf(context);
    return repeatsHero(context, heroes) || Boolean(m && (anywhere.has(m[0].replace("*", "")) || own.includes(m[1])));
  };
  const clean = (actions: StoryAction[]) => actions.map((a) => (repeats(a.context) ? { ...a, context: "" } : a));
  return { ...story, actions: { one: clean(story.actions.one), three: clean(story.actions.three) } };
}

export function buildStories(input: StoryInput): Stories {
  const eyebrow = storyEyebrow(input);
  const stories: Stories = {
    summary: summary(input, eyebrow),
    retail: retail(input),
    specs: specs(input, eyebrow),
    aeo: aeo(input, eyebrow),
    competitors: competitors(input, eyebrow),
  };
  const engines = storyEngines(input.ai);
  const eyebrowTip = engines.length > 1 ? `AI engines that answered in the date pill's window: ${engines.join(", ")}.` : null;
  const allEvidence = Object.values(stories).flatMap((story) => story.evidence.map((e) => e.figure));
  for (const id of Object.keys(stories) as StoryId[]) stories[id] = { ...withoutRepeats(stories[id], visibleHeroes(input, id), allEvidence), eyebrowTip: id === "retail" ? null : eyebrowTip, actionsPending: input.planPending };
  return stories;
}
