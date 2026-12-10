/**
 * ST-01 story column: what one story holds (docs/st01-story-spec.md section 1). The column
 * renders these; lib/story/build-stories.ts fills them. Figures still being read carry the
 * pending word (lib/pending-figure.ts) and draw the loading ring.
 */

import type { EstimateResult } from "@/lib/estimates/types";
import type { NodeStatus } from "@/lib/canvas-sdk/types";

export type StoryId = "summary" | "retail" | "specs" | "aeo" | "competitors";

/** The map bubble whose hover or focus shows each spoke story. */
export const STORY_BUBBLE: Record<Exclude<StoryId, "summary">, string> = {
  retail: "spoke-retail",
  specs: "spoke-specs",
  aeo: "spoke-aeo",
  competitors: "spoke-competitors",
};

export function storyForBubble(bubbleId: string | null | undefined): StoryId {
  const hit = Object.entries(STORY_BUBBLE).find(([, id]) => id === bubbleId);
  return (hit?.[0] as StoryId | undefined) ?? "summary";
}

/**
 * Every column figure, one owner each (spec section 3). The no-repeat test reads these keys.
 */
export type StoryFigureKey =
  | "summary-lost-named-first"
  | "summary-won-named-first"
  | "summary-buy-box-holder"
  | "summary-still-open"
  | "summary-won-back"
  | "retail-out-of-stock"
  | "retail-out-of-stock-now"
  | "retail-won-back"
  | "retail-price-match"
  | "retail-total"
  | "specs-required-fields"
  | "specs-fields-filled"
  | "specs-aplus"
  | "specs-total"
  | "aeo-answers-with-sources"
  | "aeo-store-links"
  | "aeo-guide-links"
  | "aeo-top-site"
  | "aeo-total"
  | "competitors-top-rival"
  | "competitors-top-guide";

export type StoryOpen = { spokeId: string; subTab?: string };

/** One evidence row: a plain label, then "{N} of {M}" with its status mark. */
export type StoryEvidence = {
  key: StoryFigureKey;
  label: string;
  /** "104 of 1,727", the pending word, or "Not available*". */
  figure: string;
  tone: NodeStatus;
  /** The status word beside the mark ("Behind"); null for a figure with no status rule. */
  statusWord: string | null;
  /** Caveats and counts for the custom tooltip. */
  tip: string | null;
  open: StoryOpen;
  /** Drawn by a live component the page supplies (a read the map does not load). */
  live?: "price-match";
};

/** The story's one dollar figure, a month, labeled analyst estimate. */
export type StoryDollar = {
  key: StoryFigureKey;
  /** "$48.0K", the pending word, or "Not available*". */
  figure: string;
  monthly: number | null;
  label: string;
  /** Range, freshness and any asterisk's reason, for the tooltip. */
  tip: string | null;
  /** The trail it opens: inputs, sources and formula. Null opens Revenue Estimates. */
  trail: EstimateResult | null;
  /** True when a line was missing and the spoke's largest line stands in for P1. */
  fallback: boolean;
};

/** One row of a card's ranked list of three: a slim bar sized to the leader. */
export type StoryRank = {
  rank: number;
  label: string;
  /** The bar's value; the leader's bar is full. */
  value: number;
  /** The value as printed ("46%", "21 days"). */
  text: string;
  /** The client's own row (ice blue), else a rival or a listing (gray). */
  own: boolean;
  tip?: string | null;
};

/**
 * Summary and Catalog Health: the story's one focal card (Brian Magazu, 9 Dec 2026; Worker 38.6's
 * mockup). A title and status word, a subtitle, one big figure with its N of M caption, a trend
 * whose end dot is the big figure, and a ranked list of three. Figures still read are pending.
 */
export type StoryCard = {
  key: StoryFigureKey;
  /**
   * Which live read draws the trend: the category's AI answers, Amazon stock by day, the guides
   * and blogs share of cited links, or the top rival's share. The AI Readiness card has no history,
   * so it draws a meter (chart); the option B cards draw bars (chart) and no trend.
   */
  kind: "ai-category" | "out-of-stock" | "fields-filled" | "every-field" | "guide-links" | "guide-links-by-engine" | "top-rival" | "head-to-head";
  title: string;
  subtitle: string;
  /** The status word in its status color (StatusMark rules); null until it is known. */
  status: { tone: NodeStatus; word: string } | null;
  /** "4.3%", the pending word, or "Not available*". */
  big: string;
  /** The big figure as a share, 0 to 100: the trend's last point. Null until read. */
  share: number | null;
  /** The caption: the words before the N of M, "78 of 1,815" (bold on screen), the words after. */
  countLead: string;
  count: string;
  countUnit: string;
  tip: string | null;
  rankTitle: string;
  ranks: StoryRank[];
  /** The stored category the AI card reads (ai-category only). */
  category?: string;
  /**
   * FDD A-12: the window's Unbranded Discovery answers and how many are not read yet, the same
   * tally Category Battlecards marks (ai-category only). The big figure carries UnreadMark.
   */
  unread?: { answered: number; unread: number };
  open: StoryOpen;
  /** Evidence rows the card already carries (a rank's tooltip holds the N of M): not shown again as lines. */
  replaces?: StoryFigureKey[];
  /** A chart drawn in place of the trend line: a meter for one figure with no history, or bars. */
  chart?: StoryChart | null;
  /** The brand the card follows week by week (top-rival only): the trend reads its share in each window. */
  rival?: string;
};

/** A meter (one share with no history), or a few bars whose last bar is the big figure (option B cards). */
export type StoryChart =
  | { kind: "meter"; value: number; label: string; tip: string | null }
  | { kind: "bars"; bars: Array<{ label: string; value: number; last: boolean }>; label: string; tip: string | null };

/**
 * One story's candidate cards, option A first (Brian Magazu, 10 Dec 2026). Today the story shows
 * A; a later rule can pick the candidate with the most news. A confirmed change alert takes over
 * (change alerts part 2 plugs in through ConfirmedChange; nothing builds one yet).
 */
export type StoryCardCandidate = { id: "a" | "b"; card: StoryCard };

/** The hook for change alerts part 2: a confirmed change brings the card that tells it. */
export type ConfirmedChange = { story: StoryId; confirmed: true; card: StoryCard };

/** A card's trend: points oldest first, each a share 0 to 100; the last is the big figure. */
export type StoryTrend = {
  points: number[];
  /** "Weekly, 9 Nov to 7 Dec". */
  label: string;
  /** Change from the earlier window, in points; null with no earlier window. */
  delta: number | null;
  /** "since 9 Nov"; null when the delta reads against the window before. */
  since: string | null;
  tip: string | null;
};

/** One action in the central order. */
export type StoryAction = {
  id: string;
  rank: number;
  title: string;
  /** One context line with N of M. */
  context: string;
  tone: NodeStatus;
  open: StoryOpen;
};

export type Story = {
  id: StoryId;
  name: string;
  /** Brand word and engines; one line. */
  eyebrow: string;
  /** The engines by name, for the eyebrow's tooltip. */
  eyebrowTip?: string | null;
  /** No figures. The pending word while its reads load. */
  headline: string;
  headlineTip: string | null;
  evidence: StoryEvidence[];
  /** Summary and Catalog Health: the focal card; the evidence row it shows is not repeated as a line. */
  card?: StoryCard | null;
  /** The candidates a spoke story's card is picked from; option A first. */
  candidates?: StoryCardCandidate[];
  dollar: StoryDollar | null;
  /** Summary only: won back to date sits beside the still-open figure. */
  ledger: boolean;
  /** Best-ranked first: one (the default) and three compact rows (behind the setting). */
  actions: { one: StoryAction[]; three: StoryAction[] };
  /** True while the central plan (Action Items' order) is still read: the action slot shows the loading ring. */
  actionsPending?: boolean;
  why: { label: string; open: StoryOpen };
};

export type Stories = Record<StoryId, Story>;
