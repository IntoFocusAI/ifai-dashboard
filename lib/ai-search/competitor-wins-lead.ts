import type { PieDiscData } from "@/lib/ai-search/citation-pies";
import { formatInt } from "@/lib/fender-canvas/format";
import { leadBrand } from "@/lib/brand-copy";
import type { DataStatus } from "@/lib/canvas-sdk/data-status";

/** Competitor Wins bands, the inverse of the unbranded rule (Brian Magazu, 11 Nov 2026). */
export const COMPETITOR_WINS_BANDS = { redAbove: 70, greenBelow: 35 } as const;

/** Status of the competitors' share of resolved unbranded answers. Map satellite and tab hero both use this. */
export function competitorWinsStatus(competitorWins: number, resolved: number): DataStatus | null {
  if (resolved <= 0) return null;
  const share = (100 * competitorWins) / resolved;
  if (share > COMPETITOR_WINS_BANDS.redAbove) return "bad";
  if (share < COMPETITOR_WINS_BANDS.greenBelow) return "good";
  return "okay";
}

/** "1,064 of 1,788": the N-of-M clause the hero and the Competitive Radar sentence share. */
export function competitorWinsCount(competitorWins: number, resolved: number): string {
  return `${formatInt(competitorWins)} of ${formatInt(resolved)}`;
}

/** Same words as the Competitive Radar spoke sentence for this snapshot. */
export function competitorWinsFigure(competitorWins: number, resolved: number): string {
  return `Competitors led ${competitorWinsCount(competitorWins, resolved)} resolved Unbranded Discovery answers.`;
}

/** Disc of competitor-led versus Fender/Squier-led among resolved Unbranded Discovery. */
export function competitorLeadPie(competitorWins: number, resolved: number): PieDiscData | null {
  if (resolved <= 0) return null;
  const fenderLed = resolved - competitorWins;
  if (competitorWins < 0 || fenderLed < 0) return null;
  return {
    id: "competitor-wins-lead",
    title: "Unbranded Discovery leads",
    total: resolved,
    totalLabel: "resolved Unbranded Discovery answers",
    slices: [
      { key: "competitor_brand", label: "Competitor led", count: competitorWins },
      { key: "fender", label: `${leadBrand()} led`, count: fenderLed },
    ].filter((slice) => slice.count > 0),
  };
}

/**
 * The Competitor Wins graph draws the top 10 rivals and opens to 20, never more (Brian Magazu,
 * 10 Dec 2026). The table under it and its Download CSV keep every rival.
 */
export const WINS_GRAPH_TOP = 10;
export const WINS_GRAPH_MAX = 20;

/** The rivals the graph draws: the first 10, or the first 20 when opened. Marks arrive most wins first. */
export function winsGraphMarks<T>(marks: readonly T[], opened: boolean): T[] {
  return marks.slice(0, opened ? WINS_GRAPH_MAX : WINS_GRAPH_TOP);
}
