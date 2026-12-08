"use client";

import { ChevronLeft } from "lucide-react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { SlotCard } from "@/lib/canvas-sdk/HubSlots";
import type { HubSlotFeed } from "@/lib/canvas-sdk/types";
import "@/lib/canvas-sdk/today-column.css";

type Props = {
  today: HubSlotFeed | undefined;
  /** Open, collapsed to the pill, or null before the browser decides. */
  open: boolean | null;
  onToggle: () => void;
  onOpen: (spokeId: string, subTab?: string) => void;
};

/** A slot for a story-layer part that does not exist yet. Labels only; Brian Magazu owns the wording. */
function Placeholder({ row, label, chips = 0 }: { row: string; label: string; chips?: number }) {
  return (
    <div className="today-placeholder" data-today-placeholder={row}>
      <span className="today-placeholder-line">
        <span className="today-placeholder-tag">Placeholder · {row}</span>
        <span className="today-placeholder-label">{label}</span>
      </span>
      {chips > 0 ? (
        <span className="today-placeholder-chips">
          {Array.from({ length: chips }, (_, i) => (
            <span key={i} className="today-placeholder-chip" data-today-placeholder="ST-02">
              8-wk ST-02
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

/**
 * ST-01 layout spike: the left column is a Summary Today at rest. Hover or focus on a data bubble
 * swaps it for that bubble's X-22 cards (CanvasShell renders HubSlots, unchanged, in its place). Below the collapse width it starts as
 * a "Today" pill; the viewer can collapse or open it on any screen.
 */
export function TodayColumn({ today, open, onToggle, onOpen }: Props) {
  if (!today || open === null) return null;
  if (!open) {
    return (
      <button type="button" className="today-pill" data-today-pill aria-expanded={false} onClick={onToggle}>
        Today
      </button>
    );
  }
  const [gap, opportunity, action] = today.slots;
  return (
    <section className="hub-slots today-column" aria-label={today.title} data-today-column>
      <div className="today-head">
        <p className="hub-slot-source">
          <span data-hub-slot-source {...figureTipAttrs(today.title, today.tip)}>
            {today.title}
          </span>
        </p>
        <button
          type="button"
          className="today-collapse"
          aria-label="Collapse"
          aria-expanded
          data-today-collapse
          onClick={onToggle}
        >
          <ChevronLeft size={14} aria-hidden />
        </button>
      </div>
      {/* Marc Savy's "This week" order where it fits at 1280x720: opener, headline, three chips,
          one dollar figure (the opportunity card, no ledger), the top action, the expert card. */}
      <Placeholder row="A17" label="Last-week opener" />
      <Placeholder row="ST-04" label="Headline sentence" />
      <Placeholder row="ST-03" label="Group chips" chips={3} />
      <SlotCard slot={gap} onOpen={onOpen} />
      <SlotCard slot={opportunity} onOpen={onOpen} />
      <SlotCard slot={action} onOpen={onOpen} />
      <Placeholder row="ST-07" label="Expert card" />
    </section>
  );
}
