/**
 * C-01: builds the deck from the dashboard's reads. Order follows docs/c01-deck-outline.md:
 * s1 to s9, then backstage b1 to b5. A slide without data is left out and listed in `omitted`.
 */

import { formatInt } from "@/lib/fender-canvas/format";
import {
  briefingFindingsLead,
  type BriefingFindingId,
} from "@/lib/fender-canvas/briefing-retail-lead";
import { FACT_CHECK_VERDICTS_IN_DECK } from "@/lib/ai-search/drift";
import { countRatio } from "@/lib/fender-canvas/priority-rank";
import { inPriorities, rankedFindings } from "@/lib/fender-canvas/roadmap-plan";
import { contradictionSlide, openingSlides, rivalSlide, rivalTableSlide } from "@/lib/deck/deck-ai";
import { brandSiteSlide, buyBoxDetailSlide, listingSlides, stockDetailSlide, stockLossFigure } from "@/lib/deck/deck-retail";
import {
  ANALYST_ESTIMATE,
  SOURCES,
  type DeckFigure,
  type DeckFix,
  type DeckInput,
  type DeckMarker,
  type DeckModel,
  type DeckSlide,
} from "@/lib/deck/deck-types";

const OMIT_REASON: Record<string, string> = {
  s1: "No resolved Unbranded Discovery answer in this window.",
  s2: "No resolved Unbranded Discovery answer in this window.",
  s3: "No rival led an Unbranded Discovery answer in this window.",
  s4: "None of the four listing gaps has a stored reading.",
  s5: "No stored Buy Box reading.",
  s6: "No stored MAP comparison.",
  s7: "No stored bundle reading.",
  s8: "No stored official-page reading.",
  s9: "No finding has a stored reading.",
  b1: "No rival led an Unbranded Discovery answer in this window.",
  b2: "No stored Buy Box reading.",
  b3: "No out-of-stock listing has a sales estimate.",
  b4: "No analyst estimate is stored for this client.",
  b5: "No answer contradicted a published fact in this window.",
};

/** Short action per finding, from the outline; the full action line stays in Action Items. */
function fixAction(id: BriefingFindingId, input: DeckInput): string {
  return {
    exact_official_product: `Publish one ${input.brandSite} page for each exact product`,
    map_leakage: "Raise offers below MAP back to the floor",
    splintered_bundles: "Nest each bundle under the official parent listing",
    buy_box: "Correct each offer so the Buy Box returns",
    unbranded_discovery: "Track Unbranded Discovery as the result",
  }[id];
}

const FIX_STATUS = { critical: "bad", at_risk: "okay", on_track: "good" } as const;

const TONE_STATUS = { danger: "bad", warning: "okay", success: "good" } as const;

/**
 * The first five fixes of the one central ranking (the Action Items plan), each with the rank
 * Action Items shows. Fact-check review tasks stay out of the deck (FACT_CHECK_VERDICTS_IN_DECK).
 * Without the plan, the five findings in the central order.
 */
export function deckFixes(input: DeckInput): DeckFix[] {
  if (input.plan?.length) {
    return input.plan
      .filter((item) => inPriorities(item) && !item.noReading)
      .filter((item) => FACT_CHECK_VERDICTS_IN_DECK || item.id !== "signal:fact_contradictions")
      .slice(0, 5)
      .map((item) => ({
        rank: item.rank,
        action: item.title,
        // The one count (priority-rank.ts), so slide 9 shows the N Priorities and Action Items show.
        ratio: item.count ? countRatio(item.count) : `${item.ratio ?? item.percent}${item.partial ? "*" : ""}`.trim(),
        figureLabel: item.count?.label ?? null,
        status: item.tone ? TONE_STATUS[item.tone] : null,
        statusWord: item.statusLabel,
      }));
  }
  const ai = input.tabAi ? ({ phase: "ready", snapshot: input.tabAi } as const) : ({ phase: "error", message: "" } as const);
  const { findings } = briefingFindingsLead(input.retail, input.findability, ai, { aiStale: input.aiStale ?? null });
  return rankedFindings(findings)
    .filter((row) => row.stored && row.status !== "no_reading")
    .slice(0, 5)
    .map((row, index) => ({
      rank: index + 1,
      action: fixAction(row.finding.id, input),
      ratio: row.count ? countRatio(row.count) : `${row.finding.ratio ?? ""}${row.finding.partial ? "*" : ""}`.trim(),
      figureLabel: row.count?.label ?? null,
      status: row.status === "no_reading" ? null : FIX_STATUS[row.status],
      statusWord: row.statusLabel,
    }));
}

function pipelineSlide(input: DeckInput, present: Set<string>): DeckSlide | null {
  const markers: DeckMarker[] = [];
  if (present.has("s5")) markers.push({ title: "No buy button", line: "A withheld Buy Box removes the one-click path shoppers and AI assistants use." });
  if (present.has("s6")) markers.push({ title: "Price below MAP", line: "An offer below MAP publishes a lower number than the brand agreed to advertise." });
  if (present.has("s7")) markers.push({ title: "Split bundles", line: "A bundle on its own listing keeps its reviews off the listing assistants treat as the product." });
  if (present.has("s8")) markers.push({ title: "No machine-readable specs", line: "A spec that only appears as page text has to be guessed." });
  if (markers.length === 0) return null;
  const count = ["No", "One", "Two", "Three", "Four"][markers.length];
  return {
    id: "s4",
    kind: "pipeline",
    backstage: false,
    act: "Why the listings decide it",
    headline: `AI answers are built from ${input.brand}'s listings. ${count} ${markers.length === 1 ? "gap" : "gaps"} in those listings show up in the answer.`,
    why: `An assistant can only recommend and link what the record supports. Each gap weakens ${input.brand}'s case in the answer, and the shopper's path to buy.`,
    figures: [],
    steps: ["Shopper asks", `Assistant reads listings, prices, reviews, ${input.brandSite}`, "Assistant names a product", "Shopper buys in one click"],
    markers,
    sources: [SOURCES.suppressed, SOURCES.brandSiteSpecs],
    note: "The dashboard shows the gaps and the AI position side by side. It does not measure the effect of each gap on each answer.",
  };
}

function fixesSlide(input: DeckInput): DeckSlide | null {
  const fixes = deckFixes(input);
  if (fixes.length === 0) return null;
  const meta: DeckFigure | null = input.phaseOneLift
    ? { id: "phase-one", label: "Phase 1 lift", value: `${input.phaseOneLift} a year`, ratio: null, status: null, source: SOURCES.revenueEstimates, tip: null, estimate: true }
    : null;
  return {
    id: "s9",
    kind: "fixes",
    backstage: false,
    act: "What to fix first",
    headline: `${["No", "One fix", "Two fixes", "Three fixes", "Four fixes", "Five fixes"][fixes.length]}, in the order the dashboard ranks them.`,
    why: "Each fix closes one of the gaps an assistant repeats.",
    figures: [],
    fixes,
    meta,
    sources: meta ? [SOURCES.actionItems, SOURCES.revenueEstimates] : [SOURCES.actionItems],
    note: "The order is the dashboard's own priority list on Action Items. Close by agreeing who owns the first fix.",
  };
}

function estimatesSlide(input: DeckInput): DeckSlide | null {
  const rows: string[][] = [];
  if (input.phaseOneLift) rows.push(["Phase 1 lift, a year", input.phaseOneLift, SOURCES.revenueEstimates]);
  if (input.enterprisePotential) rows.push(["Full portfolio potential, a year", input.enterprisePotential, SOURCES.revenueEstimates]);
  const stock = stockLossFigure(input);
  if (stock?.figure) rows.push([stock.figure.label, `${stock.figure.value} (${stock.figure.ratio})`, SOURCES.outOfStock]);
  if (rows.length === 0) return null;
  return {
    id: "b4",
    kind: "table",
    backstage: true,
    act: "Backstage",
    headline: "Analyst estimates, each with its source tab.",
    why: "Every dollar figure in this deck is an analyst estimate.",
    figures: [],
    table: { columns: ["Estimate", ANALYST_ESTIMATE, "Source"], rows, caption: `${formatInt(rows.length)} analyst estimates.` },
    sources: [...new Set(rows.map((row) => row[2]))],
    note: "The inputs and formula behind each estimate open on its source tab.",
  };
}

function emptyDeckSlide(input: DeckInput): DeckSlide {
  return {
    id: "s1",
    kind: "title",
    backstage: false,
    act: "Where the brand stands in AI answers",
    headline: `No reading for ${input.brand} is stored yet.`,
    why: "Each slide appears once its tab has a stored reading.",
    figures: [],
    sources: [],
    note: "The deck fills in as IntoFocus loads this client's data.",
  };
}

export function buildDeck(input: DeckInput): DeckModel {
  const opening = openingSlides(input, input.tabAi);
  const rivals = rivalSlide(input, input.tabAi);
  const listings = listingSlides(input);
  const site = brandSiteSlide(input);
  const present = new Set([...listings, ...(site ? [site] : [])].map((slide) => slide.id));
  const main = [...opening, rivals, pipelineSlide(input, present), ...listings, site, fixesSlide(input)];
  const backstage = [
    rivalTableSlide(input, input.tabAi),
    buyBoxDetailSlide(input),
    stockDetailSlide(input),
    estimatesSlide(input),
    contradictionSlide(input, input.tabAi),
  ];
  const slides = [...main, ...backstage].filter((slide): slide is DeckSlide => slide != null);
  const ids = new Set(slides.map((slide) => slide.id));
  const omitted = Object.keys(OMIT_REASON)
    .filter((id) => !ids.has(id))
    .map((id) => ({ id, reason: OMIT_REASON[id] }));
  // X-35: a client with no stored reading yet still gets a deck that opens, on one cover slide.
  if (slides.length === 0) slides.push(emptyDeckSlide(input));
  return {
    brand: input.brand,
    title: `${input.brand} in AI search: what the listings are costing`,
    window: input.windowLabel,
    asOf: input.asOf,
    slides,
    omitted,
  };
}
