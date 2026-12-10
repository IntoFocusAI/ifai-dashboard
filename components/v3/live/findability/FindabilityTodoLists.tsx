"use client";

import { useId, useMemo, useState } from "react";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { FindabilityTable } from "@/components/v3/live/findability/FindabilityTable";
import { OutcomeChevron } from "@/components/v3/live/findability/OutcomeChevron";
import { formatInt } from "@/lib/fender-canvas/format";
import type { FindabilityRow } from "@/lib/findability/outcomes";
import {
  FINDABILITY_TODO_KEYS,
  TODO_DEFINITION,
  TODO_LABEL,
  countTodos,
  rowsForTodo,
  type FindabilityTodoKey,
} from "@/lib/findability/todo-lists";
import { DEALER_BUNDLE_NOT_LOADED } from "@/lib/findability/copy";

/**
 * D-02: the to-do lists that come out of the weekly recheck. Each count opens its listings in the
 * same table as the outcomes, with the reason each listing did not match a page. Round 3b (Brian
 * Magazu, 9 Dec 2026): the row starts closed behind its heading, like the Catalog Health explainers,
 * and opens on click. The counts stay in the page while closed (hidden).
 */
export function FindabilityTodoLists({
  rows,
  bundleLoaded,
}: {
  rows: readonly FindabilityRow[];
  /** False when the retail read behind dealer bundles did not load. */
  bundleLoaded: boolean;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const [selected, setSelected] = useState<FindabilityTodoKey | null>(null);
  const counts = useMemo(() => countTodos(rows), [rows]);
  const listed = useMemo(() => (selected ? rowsForTodo(rows, selected) : []), [rows, selected]);

  return (
    <div className="findability-todos" data-findability-todos="true" style={{ marginTop: 12 }}>
      <button
        type="button"
        className="findability-note findability-todos-heading findability-todos-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        data-findability-todos-toggle=""
        onClick={() => setOpen((value) => !value)}
      >
        To do from the recheck
        <OutcomeChevron />
      </button>
      <div id={bodyId} hidden={!open} data-findability-todos-body="">
        <div className="findability-outcomes">
          {FINDABILITY_TODO_KEYS.map((key) => {
            const label = TODO_LABEL[key];
            const unavailable = key === "bundle_no_page" && !bundleLoaded;
            const isSelected = selected === key;
            return (
              <div
                key={key}
                className="metric-card-sm findability-outcome"
                data-selected={isSelected ? "true" : "false"}
                data-findability-todo={key}
              >
                <span className="metric-card-label">
                  <FigureTip title={label} desc={TODO_DEFINITION[key]()}>
                    {label}
                  </FigureTip>
                </span>
                {unavailable ? (
                  <span className="findability-count-value" data-findability-todo-count="unavailable">
                    <FigureTip title={label} desc={DEALER_BUNDLE_NOT_LOADED}>
                      Not available*
                    </FigureTip>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="findability-count"
                    aria-pressed={isSelected}
                    aria-expanded={isSelected}
                    data-findability-todo-count={counts[key]}
                    aria-label={`${formatInt(counts[key])} ${label}`}
                    onClick={() => setSelected((current) => (current === key ? null : key))}
                  >
                    <span className="findability-count-value">{formatInt(counts[key])}</span>
                    <OutcomeChevron />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {selected ? (
          <div className="content-box" style={{ marginTop: 4 }}>
            <div className="content-box-title">
              <span>{TODO_LABEL[selected]}</span>
              <span className="tag-badge tag-neutral">{formatInt(listed.length)} listings</span>
            </div>
            <FindabilityTable
              key={selected}
              outcome="completed_not_found"
              todo={selected}
              rows={listed}
              bundleLoaded={bundleLoaded}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
