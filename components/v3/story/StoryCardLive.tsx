"use client";

import { useMemo } from "react";
import { useAiHistory } from "@/components/v3/live/ai-search/AiHistoryContext";
import { useFocusWindows } from "@/components/v3/live/useFocusWindows";
import { usePortfolioRetailSnapshot } from "@/components/v3/live/usePortfolioRetailSnapshot";
import { monitoredListingsTotal } from "@/lib/fender-canvas/monitored-listings";
import { useStoryStock, STOCK_TREND_DAYS } from "@/components/v3/story/useStoryStock";
import { StoryCardView } from "@/lib/canvas-sdk/story/StoryCard";
import { categoryTrend, stockCard, stockTrend, trendStatus } from "@/lib/story/cards";
import type { Story, StoryCard } from "@/lib/story/types";

type Open = (spokeId: string, subTab?: string) => void;

const lastDay = (calls: readonly { created_at?: string | null }[]) =>
  calls.reduce<string | null>((top, call) => {
    const d = call.created_at?.slice(0, 10) ?? null;
    return d && (!top || d > top) ? d : top;
  }, null);

/**
 * Summary's card with its trend: the window's figure (the story's own read) and the 30 days
 * before, the earlier window Action Items and the Roadmap already read (useFocusWindows).
 */
function SummaryCard({ story, card, onOpen }: { story: Story; card: StoryCard; onOpen: Open }) {
  const windows = useFocusWindows();
  const { windowEnd } = useAiHistory();
  // The React Compiler memoizes this: it reruns when the windows or the card change.
  const current = windows.phase === "ready" ? (windows.windows.current?.calls ?? []) : null;
  const previous = windows.phase === "ready" ? (windows.windows.previous?.calls ?? null) : null;
  const end = current ? (windowEnd ?? lastDay(current)) : null;
  const trend = card.category && card.share != null && current && end ? categoryTrend({ category: card.category, latest: card.share, end, current, previous }) : null;
  return <StoryCardView card={card} trend={trend} why={story.why} higherIsWorse={false} onOpen={onOpen} />;
}

/**
 * Catalog Health's card: the Out of Stock tab's rows today, and Keepa's daily stretches as the trend.
 * One listing base for the whole story (decision 242): all monitored listings, the Retail Overview's
 * base and the analysis line's (monitoredListingsTotal, the shared retail read).
 */
function RetailCard({ story, onOpen }: { story: Story; onOpen: Open }) {
  const read = useStoryStock();
  const retail = usePortfolioRetailSnapshot();
  const monitored = retail.phase === "ready" ? monitoredListingsTotal(retail.snapshot) : null;
  const { card, trend } = useMemo(() => {
    if (read.phase !== "ready") return { card: stockCard(read.phase), trend: null };
    if (retail.phase === "loading") return { card: stockCard("loading"), trend: null };
    const base = stockCard({ rows: read.rows, population: monitored });
    if (!read.stretches || !read.end || !monitored) return { card: base, trend: null };
    const t = stockTrend(read.stretches, monitored, read.end, STOCK_TREND_DAYS);
    return { card: { ...base, status: trendStatus(t.delta, true) }, trend: t };
  }, [read, retail.phase, monitored]);
  return (
    <div className="story-card-host" data-story-trend-end={trend ? trend.counts[trend.counts.length - 1] : undefined}>
      <StoryCardView card={card} trend={trend} why={story.why} higherIsWorse onOpen={onOpen} />
    </div>
  );
}

/** The focal card a story shows, with its live trend. */
export function StoryCardLive({ story, onOpen }: { story: Story; onOpen: Open }) {
  const card = story.card;
  if (!card) return null;
  if (card.kind === "out-of-stock") return <RetailCard story={story} onOpen={onOpen} />;
  return <SummaryCard story={story} card={card} onOpen={onOpen} />;
}
