"use client";

import { ChevronLeft } from "lucide-react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { ActionCard, ActionPending, ActionRows, DollarCard, EvidenceRow, LedgerCard } from "@/lib/canvas-sdk/story/StoryParts";
import type { CanvasStory } from "@/lib/canvas-sdk/types";
import type { Story } from "@/lib/story/types";
import "@/lib/canvas-sdk/story/story-column.css";

/** The column's label (Brian Magazu, 8 Dec 2026, answer 1). */
export const STORY_LABEL = "This week";

type Props = {
  story: Story;
  slots: Omit<CanvasStory, "stories">;
  /** One action (the default) or three compact rows (the setting Brian chooses from). */
  actionCount: 1 | 3;
  onFold: () => void;
  onOpen: (spokeId: string, subTab?: string) => void;
};

/**
 * ST-01: one story in the fixed template (spec section 1): head row, eyebrow, headline,
 * evidence, the dollar figure (Summary: the ledger), the top action, the Why link, the expert.
 */
export function StoryColumn({ story, slots, actionCount, onFold, onOpen }: Props) {
  const actions = actionCount === 3 ? story.actions.three : story.actions.one;
  // Three action rows take evidence row 3's place (spec section 5, decision 5's alternative).
  const evidence = actionCount === 3 ? story.evidence.slice(0, 2) : story.evidence;
  return (
    <section className="story-column" aria-label={`${STORY_LABEL}: ${story.name}`} data-story-column={story.id} data-hub-slots>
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
      <div className="story-evidence-list">
        {evidence.map((row) => (
          <EvidenceRow key={row.key} row={row} live={row.live ? slots.liveFigure?.(row.live) : undefined} onOpen={onOpen} />
        ))}
      </div>
      {story.ledger ? (
        (slots.ledger?.(onOpen) ?? <LedgerCard open={story.dollar} wonBack={null} onOpen={onOpen} />)
      ) : story.dollar ? (
        <DollarCard dollar={story.dollar} onOpen={onOpen} />
      ) : null}
      {story.actionsPending ? (
        <ActionPending count={actionCount} />
      ) : actionCount === 3 ? (
        actions.length ? <ActionRows actions={actions} onOpen={onOpen} /> : null
      ) : actions[0] ? (
        <ActionCard action={actions[0]} onOpen={onOpen} />
      ) : null}
      <button type="button" className="story-why" data-story-why data-story-tab={story.why.open.subTab ?? ""} onClick={() => onOpen(story.why.open.spokeId, story.why.open.subTab)}>
        {story.why.label}
      </button>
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
