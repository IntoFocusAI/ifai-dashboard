"use client";

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FigureTip, figureTipAttrs } from "@/components/v3/live/FigureTip";
import { EstimateTrail } from "@/components/v3/live/estimates/EstimateTrail";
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
  OTHER_WINDOW_TIP,
  progressDate,
  rowEstimateText,
  windowLabel,
} from "@/components/v3/live/progress/progress-copy";

/** The estimate a Done item carried, opening its inputs, sources and formula (the shared trail drawer). */
function CarriedEstimate({ entry }: { entry: ProgressEntry }) {
  const [host, setHost] = useState<Element | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setHost(null);
    ref.current?.focus();
  }, []);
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
  if (!result) return <span>{text}</span>;
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="estimate-trail-trigger progress-trail-trigger"
        onClick={() => setHost(ref.current?.closest(".ifai-canvas") ?? document.body)}
        aria-haspopup="dialog"
        aria-expanded={host != null}
        data-progress-trail={entry.record.id}
      >
        {text}
      </button>
      {host ? createPortal(<EstimateTrail result={result} onClose={close} />, host) : null}
    </>
  );
}

/** Done items by 30-60-90 window, newest first, each with its date done and the estimate it carried. */
export function ProgressDoneList({ entries }: { entries: readonly ProgressEntry[] }) {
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
                    <CarriedEstimate entry={entry} />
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
