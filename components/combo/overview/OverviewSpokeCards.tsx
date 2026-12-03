"use client";

import { ArrowRight } from "lucide-react";
import { dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { formatInt } from "@/lib/fender-canvas/format";
import { hubSlotRoleLabel } from "@/lib/fender-canvas/hub-slots";
import type { CanvasSpec, HubSlot, HubSlotFeed } from "@/lib/canvas-sdk/types";
import { Figure, ShareBar, Term } from "@/components/combo/overview/OverviewParts";
import { KPI_BUBBLES } from "@/components/combo/overview/overview-data";

type Open = (spokeId: string, subTab?: string) => void;

function Slot({ slot, onOpen }: { slot: HubSlot; onOpen: Open }) {
  const status = /\d/.test(slot.figure) ? dataStatusFromNode(slot.tone) : null;
  const chart = slot.chart;
  const estimate = slot.note?.startsWith("Analyst estimate") ? slot.note : null;
  return (
    <div className="ov-slot" data-ov-slot={slot.role}>
      <span className="ov-slot-role">{hubSlotRoleLabel(slot.role)}</span>
      <div className="ov-slot-row">
        <Figure
          value={slot.figure}
          status={status}
          word={status ? slot.statusWord : undefined}
          title={slot.label}
          note={chart ? slot.detail : null}
          className="ov-slot-figure"
        />
        {!status && slot.statusWord ? <span className="ov-slot-word">{slot.statusWord}</span> : null}
      </div>
      <button type="button" className="ov-slot-label" onClick={() => onOpen(slot.spokeId, slot.subTab)}>
        {slot.label}
      </button>
      {chart && chart.total > 0 ? (
        <div className="ov-slot-chart">
          <ShareBar
            part={chart.part}
            total={chart.total}
            label={`${formatInt(chart.part)} ${chart.partLabel}. ${formatInt(chart.total - chart.part)} ${chart.restLabel}.`}
          />
          <span className="ov-slot-n">
            {formatInt(chart.part)} of {formatInt(chart.total)} {chart.unit ?? "listings"}
          </span>
        </div>
      ) : (
        <Term title={slot.label} desc={slot.detail.length > 140 ? slot.detail : null} className="ov-slot-detail">
          {slot.detail}
        </Term>
      )}
      {estimate ? <span className="ov-est">{estimate}</span> : null}
    </div>
  );
}

function SpokeCard({ feed, spec, onOpen }: { feed: HubSlotFeed; spec: CanvasSpec; onOpen: Open }) {
  const node = spec.nodes?.find((n) => n.id === feed.bubbleId);
  const spokeId = node?.spokeId ?? feed.slots[0].spokeId;
  return (
    <article className="combo-card ov-spoke" data-ov-spoke={feed.bubbleId} aria-label={feed.title}>
      <header className="ov-spoke-head">
        <h3 className="combo-h2">{feed.title}</h3>
        <button type="button" className="combo-link ov-open" onClick={() => onOpen(spokeId, node?.subTab)}>
          Open <ArrowRight aria-hidden="true" size={13} />
        </button>
      </header>
      <div className="ov-slots">
        {feed.slots.map((slot) => (
          <Slot key={slot.role} slot={slot} onOpen={onOpen} />
        ))}
      </div>
    </article>
  );
}

/** Gap, opportunity and next action for each main area: the map's hover slots, laid flat. */
export function OverviewSpokeCards({ spec, onOpen }: { spec: CanvasSpec; onOpen: Open }) {
  const feeds = spec.hubSlots ?? {};
  const ordered = [
    ...KPI_BUBBLES.map((id) => feeds[id]).filter(Boolean),
    ...Object.values(feeds).filter((feed) => !(KPI_BUBBLES as readonly string[]).includes(feed.bubbleId)),
  ];
  if (!ordered.length) return null;
  return (
    <div className="ov-spokes">
      {ordered.map((feed) => (
        <SpokeCard key={feed.bubbleId} feed={feed} spec={spec} onOpen={onOpen} />
      ))}
    </div>
  );
}
