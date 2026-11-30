"use client";

import { useRef, type KeyboardEvent } from "react";

type Props = {
  spokeId: string;
  tabs: string[];
  newTabs?: string[];
  active: number;
  onTab: (idx: number) => void;
};

/** Underline tabs. The "New" marker is drawn by CSS so the tab text stays its name (deep links, tests). */
export function SpokeTabs({ spokeId, tabs, newTabs, active, onTab }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  if (tabs.length < 2) return null;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = (active + step + tabs.length) % tabs.length;
    onTab(next);
    listRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  }

  return (
    <div className="combo-spoke-tabs" role="tablist" aria-label="Sections" ref={listRef} onKeyDown={onKeyDown}>
      {tabs.map((tabName, idx) => {
        const isNew = newTabs?.includes(tabName);
        return (
          <button
            key={tabName}
            type="button"
            role="tab"
            aria-selected={idx === active}
            aria-controls={`combo-spoke-panel-${spokeId}`}
            tabIndex={idx === active ? 0 : -1}
            className={`combo-spoke-tab${idx === active ? " active" : ""}`}
            data-new-tab={isNew ? "" : undefined}
            aria-description={isNew ? "New" : undefined}
            onClick={() => onTab(idx)}
          >
            {tabName}
          </button>
        );
      })}
    </div>
  );
}
