"use client";

import { useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { StoryCardView, EvidenceLine } from "@/lib/canvas-sdk/story/StoryCard";
import { ActionCard, ActionPending, ActionRows, DollarCard, EvidenceRow, LedgerCard } from "@/lib/canvas-sdk/story/StoryParts";
import { useStoryFit } from "@/lib/canvas-sdk/story/useStoryFit";
import type { CanvasStory } from "@/lib/canvas-sdk/types";
import type { Story } from "@/lib/story/types";
import "@/lib/canvas-sdk/story/story-column.css";
import "@/lib/canvas-sdk/story/story-contrast.css";

/** The column's label (Brian Magazu, 8 Dec 2026, answer 1). */
export const STORY_LABEL = "This week";

type Open = (spokeId: string, subTab?: string) => void;

type Props = {
  story: Story;
  slots: Omit<CanvasStory, "stories">;
  /** One action (the default) or three compact rows (the setting Brian chooses from). */
  actionCount: 1 | 3;
  onFold: () => void;
  onOpen: Open;
};

/** The dollar figure: Summary's ledger, Catalog Health's strip, or the spoke's one card. */
function Dollar({ story, slots, onOpen }: { story: Story; slots: Props["slots"]; onOpen: Open }) {
  if (story.card && story.id !== "summary" && slots.strip) return <>{slots.strip(story, onOpen)}</>;
  if (story.ledger) return <>{slots.ledger?.(onOpen) ?? <LedgerCard open={story.dollar} wonBack={null} onOpen={onOpen} />}</>;
  return story.dollar ? <DollarCard dollar={story.dollar} onOpen={onOpen} /> : null;
}

/**
 * ST-01: one story in the fixed template (spec section 1): head row, eyebrow, headline, then the
 * evidence, the dollar figure, the top action, the Why link and the expert. Summary and Catalog
 * Health read as one focal card (Brian Magazu, 9 Dec 2026): one or two muted analysis lines, the
 * card (with the Why link inside), a slim dollar strip, a one-row action, the slim expert row.
 * AI Readiness, AI Search Visibility and Competitive Radar follow the same layout (10 Dec 2026).
 * The lines come in priority order; the lowest drop first when the column would pass the bottom
 * of the window (useStoryFit, Brian Magazu, 10 Dec 2026).
 */
export function StoryColumn({ story, slots, actionCount, onFold, onOpen }: Props) {
  const actions = actionCount === 3 ? story.actions.three : story.actions.one;
  const card = story.card ?? null;
  // Three action rows take evidence row 3's place (spec section 5, decision 5's alternative).
  // A card's own figure, and the rows it carries in its ranks, are not repeated as lines.
  const shown = (key: Story["evidence"][number]["key"]) => card != null && key !== card.key && !(card.replaces ?? []).includes(key);
  const evidence = card ? story.evidence.filter((row) => shown(row.key)).slice(0, 2) : actionCount === 3 ? story.evidence.slice(0, 2) : story.evidence;
  const live = (row: Story["evidence"][number]) => (row.live ? slots.liveFigure?.(row.live) : undefined);
  const ref = useRef<HTMLElement>(null);
  useStoryFit(ref);
  return (
    <section ref={ref} className={`story-column${card ? " is-card" : ""}`} aria-label={`${STORY_LABEL}: ${story.name}`} data-story-column={story.id}>
      <div className="story-head">
        <p className="story-head-name">
          <span className="story-head-week">{STORY_LABEL}</span>
          <span data-story-name {...figureTipAttrs("How this is chosen", story.headlineTip)}>
            {story.name}
          </span>
        </p>
        <button type="button" className="story-fold" aria-label="Fold" aria-expanded data-story-fold onClick={onFold}>
          <ChevronLeft size={14} aria-hidden />
        </button>
      </div>
      <p className="story-eyebrow">
        <span {...figureTipAttrs("AI engines", story.eyebrowTip)}>{story.eyebrow}</span>
      </p>
      <p className="story-headline" data-story-headline>
        <PendingFigure value={story.headline} />
      </p>
      {card ? (
        <div className="story-lines">
          {evidence.map((row, index) => (
            <EvidenceLine key={row.key} row={row} live={live(row)} onOpen={onOpen} rank={index + 1} />
          ))}
        </div>
      ) : (
        <div className="story-evidence-list">
          {evidence.map((row) => (
            <EvidenceRow key={row.key} row={row} live={live(row)} onOpen={onOpen} />
          ))}
        </div>
      )}
      {card ? (slots.card?.(story, onOpen) ?? <StoryCardView card={card} trend={null} why={story.why} higherIsWorse={card.kind === "out-of-stock" ? true : card.kind === "ai-category" ? false : null} onOpen={onOpen} />) : null}
      <Dollar story={story} slots={slots} onOpen={onOpen} />
      {story.actionsPending ? (
        <ActionPending count={actionCount} />
      ) : actionCount === 3 ? (
        actions.length ? <ActionRows actions={actions} onOpen={onOpen} /> : null
      ) : actions[0] ? (
        <ActionCard action={actions[0]} onOpen={onOpen} slim={Boolean(card)} />
      ) : null}
      {card ? null : (
        <button type="button" className="story-why" data-story-why data-story-tab={story.why.open.subTab ?? ""} onClick={() => onOpen(story.why.open.spokeId, story.why.open.subTab)}>
          {story.why.label}
        </button>
      )}
      {slots.expert ? slots.expert(actions[0] ?? null) : null}
    </section>
  );
}

/** Folded: the "This week" pill. Opening it is remembered per viewer. */
export function StoryPill({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="story-pill" data-story-pill aria-expanded={false} onClick={onOpen}>
      {STORY_LABEL}
    </button>
  );
}
