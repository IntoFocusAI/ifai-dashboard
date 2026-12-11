"use client";

import type { ComboNavItem } from "@/components/combo/shell/combo-nav";
import { OVERVIEW_VIEW } from "@/components/combo/useComboRoute";
import { useEffect, useRef } from "react";

type Props = {
  items: ComboNavItem[];
  view: string;
  onOpen: (spokeId: string) => void;
};

/**
 * Sticky page tabs: "This week", then one per spoke in map order. Scrolls sideways on phones
 * and keeps the current tab in view.
 */
export function ComboSubNav({ items, view, onOpen }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  // Scroll only the tab strip (never the page) so the current tab is in view.
  useEffect(() => {
    const reveal = () => {
      const list = listRef.current;
      const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!list || !current) return;
      const left = current.offsetLeft; // the strip is the offset parent (position: relative)
      const right = left + current.offsetWidth;
      if (left < list.scrollLeft) list.scrollLeft = Math.max(left - 16, 0);
      else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 16;
    };
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [view]);

  const tabs: ComboNavItem[] = [{ id: OVERVIEW_VIEW, label: "This week" }, ...items];

  return (
    <nav className="combo-subnav" aria-label="Dashboard pages">
      <div className="combo-subnav-inner" ref={listRef}>
        {tabs.map((item) => {
          const on = item.id === view;
          return (
            <button
              key={item.id}
              type="button"
              className={`combo-subnav-tab${on ? " is-on" : ""}`}
              aria-current={on ? "page" : undefined}
              onClick={() => onOpen(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
