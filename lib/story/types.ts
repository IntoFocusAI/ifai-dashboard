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
  | "retail-price-match"
  | "retail-total"
  | "specs-required-fields"
  | "specs-aplus"
  | "specs-total"
  | "aeo-answers-with-sources"
  | "aeo-store-links"
  | "aeo-top-site"
  | "aeo-total"
  | "competitors-top-rival"
  | "competitors-top-guide"
  | "competitors-outreach";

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
  /** A range-only figure ("$4.4K–$13.2K"): the approved AI slices. */
  range?: boolean;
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
