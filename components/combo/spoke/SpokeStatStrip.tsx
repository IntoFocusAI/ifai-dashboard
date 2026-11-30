"use client";

import { StatusGlyph } from "@/components/v3/live/StatusMark";
import { dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { formatInt } from "@/lib/fender-canvas/format";
import type { HubSlot, HubSlotChart, HubSlotFeed, HubSlotRole } from "@/lib/canvas-sdk/types";

/** Same role names as the canvas hub slots (lib/canvas-sdk/HubSlots.tsx). */
const ROLE_LABEL: Record<HubSlotRole, string> = {
  gap: "Performance gap",
  opportunity: "Opportunity",
  action: "Next action",
};

type Props = {
  feed: HubSlotFeed;
  spokeId: string;
  /** Tab names of this spoke, to show where a slot leads. */
  tabs: string[];
  onSlot: (slot: HubSlot) => void;
};

/** N of M as a two-part bar: the measured part in accent, the rest in hairline gray. */
function SlotBar({ chart }: { chart: HubSlotChart }) {
  const share = chart.total > 0 ? Math.min(100, Math.max(0, (chart.part / chart.total) * 100)) : 0;
  const rest = chart.total - chart.part;
  return (
    <span className="combo-stat-chart">
      <span
        className="combo-stat-bar"
        role="img"
        aria-label={`${formatInt(chart.part)} ${chart.partLabel}. ${formatInt(rest)} ${chart.restLabel}. Total ${formatInt(chart.total)}.`}
      >
        <span className="combo-stat-bar-fill" style={{ width: `${share}%` }} />
      </span>
      <span className="combo-stat-chart-text">
        {formatInt(chart.part)} of {formatInt(chart.total)} {chart.unit ?? "listings"}
      </span>
    </span>
  );
}

function SlotCard({ slot, spokeId, tabs, onSlot }: { slot: HubSlot } & Omit<Props, "feed">) {
  const mark = dataStatusFromNode(slot.tone);
  const sameSpoke = slot.spokeId === spokeId;
  const leads = !sameSpoke || Boolean(slot.subTab);
  // An "Analyst estimate" note is a required label, so it stays on screen; others sit in the tooltip.
  const estimate = slot.note?.startsWith("Analyst estimate");
  const tipNote = !estimate && slot.note?.trim() ? slot.note : null;
  const target = sameSpoke ? (slot.subTab ? tabs.find((tab) => tab.toLowerCase().includes(slot.subTab!.toLowerCase())) : null) : null;

  const body = (
    <>
      <span className="combo-eyebrow combo-stat-role">{ROLE_LABEL[slot.role]}</span>
      <span className="combo-stat-figure-row">
        <span className={`combo-num combo-stat-figure tone-${slot.tone}`} data-hub-slot-figure>
          {slot.figure}
        </span>
        {mark ? (
          <span className={`combo-stat-status data-status-${mark}`} data-hub-slot-status>
            <StatusGlyph status={mark} />
            {slot.statusWord}
          </span>
        ) : (
          <span className="combo-stat-status" data-hub-slot-status>
            {slot.statusWord}
          </span>
        )}
      </span>
      {tipNote ? (
        <span
          className="combo-stat-label ifai-term"
          data-ifai-tooltip-title={slot.label}
          data-ifai-tooltip-desc={tipNote}
          tabIndex={0}
          aria-label={`${slot.label}: ${tipNote}`}
        >
          {slot.label}
        </span>
      ) : (
        <span className="combo-stat-label">{slot.label}</span>
      )}
      {slot.chart ? <SlotBar chart={slot.chart} /> : <span className="combo-stat-detail">{slot.detail}</span>}
      {estimate ? <span className="combo-stat-note">{slot.note}</span> : null}
      {leads ? <span className="combo-stat-go">{target ?? "Open"} →</span> : null}
    </>
  );

  if (!leads) {
    return (
      <div className={`combo-card combo-stat tone-${slot.tone}`} data-hub-slot={slot.role}>
        {body}
      </div>
    );
  }
  return (
    <div
      role="button"
      tabIndex={0}
      className={`combo-card combo-stat combo-stat-link tone-${slot.tone}`}
      data-hub-slot={slot.role}
      data-hub-slot-tab={slot.subTab ?? ""}
      onClick={() => onSlot(slot)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSlot(slot);
      }}
    >
      {body}
    </div>
  );
}

/** The spoke's three hub signals (gap, opportunity, next action) as KPI cards. */
export function SpokeStatStrip({ feed, spokeId, tabs, onSlot }: Props) {
  return (
    <section className="combo-stat-strip" aria-label={`${feed.title} signals`} data-hub-slots>
      {feed.slots.map((slot) => (
        <SlotCard key={slot.role} slot={slot} spokeId={spokeId} tabs={tabs} onSlot={onSlot} />
      ))}
    </section>
  );
}
