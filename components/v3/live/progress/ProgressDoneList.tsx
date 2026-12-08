"use client";

import { Info } from "lucide-react";
import { FigureTip, figureTipAttrs } from "@/components/v3/live/FigureTip";
import { TrailButton } from "@/components/v3/live/progress/TrailButton";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import { byWindow, snapshotEstimate, type ProgressEntry } from "@/lib/roadmap/progress";
import {
  LIST_DONE_HEAD,
  LIST_EMPTY,
  LIST_ESTIMATE_HEAD,
  LIST_ITEM_HEAD,
  LIST_TITLE,
  NO_ESTIMATE,
  NO_ESTIMATE_TIP,
  NO_SNAPSHOT_TIP,
  NOT_AVAILABLE_TIP,
  NOT_ADDED_TITLE,
  notAddedTip,
  OTHER_WINDOW_TIP,
  progressDate,
  rowEstimateText,
  windowLabel,
} from "@/components/v3/live/progress/progress-copy";

/** The estimate a Done item carried, opening its inputs, sources and formula (the shared trail drawer). */
function CarriedEstimate({ entry, added }: { entry: ProgressEntry; added: boolean }) {
  if (!entry.monthly) {
    const reason = entry.snapshot?.reason_code;
    if (reason === "not_available") {
      return (
        <FigureTip title={READ_NOT_AVAILABLE} desc={NOT_AVAILABLE_TIP} testId="progress-row-na">
          {READ_NOT_AVAILABLE}
        </FigureTip>
      );
    }
    return (
      <FigureTip title={NO_ESTIMATE} desc={entry.snapshot ? NO_ESTIMATE_TIP : NO_SNAPSHOT_TIP} testId="progress-row-none">
        {NO_ESTIMATE}
      </FigureTip>
    );
  }
  const result = snapshotEstimate(entry.snapshot);
  const text = rowEstimateText(entry.monthly.mid);
  const figure = result ? (
    <TrailButton result={result} testId={entry.record.id}>
      {text}
    </TrailButton>
  ) : (
    <span>{text}</span>
  );
  if (added) return figure;
  // Overlap rules 2 and 6: listed, not added. The reason lives in the tooltip (let the data speak).
  return (
    <span className="progress-not-added" data-progress-not-added="">
      {figure}
      <span {...figureTipAttrs(NOT_ADDED_TITLE, notAddedTip(entry.snapshot?.estimate_line ?? null), "progress-not-added")} className="ifai-term progress-info">
        <Info size={12} aria-hidden />
      </span>
    </span>
  );
}

/** Done items by 30-60-90 window, newest first, each with its date done and the estimate it carried. */
export function ProgressDoneList({ entries, added }: { entries: readonly ProgressEntry[]; added: ReadonlySet<string> }) {
  const groups = byWindow(entries);
  return (
    <section className="content-box progress-list" data-progress-list={entries.length}>
      <h3 className="progress-box-title">{LIST_TITLE}</h3>
      {groups.length === 0 ? (
        <p className="plan-note" data-progress-list-empty="">
          {LIST_EMPTY}
        </p>
      ) : (
        <table className="progress-table">
          <thead>
            <tr>
              <th scope="col">{LIST_ITEM_HEAD}</th>
              <th scope="col">{LIST_DONE_HEAD}</th>
              <th scope="col" className="table-num">
                {LIST_ESTIMATE_HEAD}
              </th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.window} data-progress-window={group.window}>
              <tr className="progress-window-row">
                <th scope="rowgroup" colSpan={3}>
                  {group.window === "other" ? (
                    <span {...figureTipAttrs(windowLabel(group.window), OTHER_WINDOW_TIP, "progress-other")}>{windowLabel(group.window)}</span>
                  ) : (
                    windowLabel(group.window)
                  )}
                </th>
              </tr>
              {group.entries.map((entry) => (
                <tr key={entry.record.id} data-progress-item={entry.record.entity_key}>
                  <td>{entry.label}</td>
                  <td className="progress-date">{progressDate(entry.doneAt)}</td>
                  <td className="table-num">
                    <CarriedEstimate entry={entry} added={added.has(entry.record.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
    </section>
  );
}
