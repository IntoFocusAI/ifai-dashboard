"use client";

import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PARTIAL_MARK } from "@/lib/fender-canvas/canvas-reads";
import type { PriorityItem } from "@/lib/canvas-sdk/types";

/**
 * A Priorities card's reason. A range-only analyst estimate in it shows its mid, with the range in
 * the figure's tooltip and the brand sales placeholder in its asterisk's (Brian Magazu, 30 Nov 2026).
 */
export function PriorityWhy({ item }: { item: Pick<PriorityItem, "why" | "whyFigure"> }) {
  const figure = item.whyFigure;
  const marked = figure ? `${figure.text}${figure.asteriskTip ? PARTIAL_MARK : ""}` : null;
  const at = figure && marked ? item.why.indexOf(marked) : -1;
  if (!figure || at < 0) return <>{item.why}</>;
  return (
    <>
      {item.why.slice(0, at)}
      <span {...figureTipAttrs("Analyst estimate", figure.rangeTip, "priority-slice-range")} data-priority-range={figure.rangeTip}>
        {figure.text}
      </span>
      {figure.asteriskTip ? (
        <span {...figureTipAttrs("Brand sales placeholder", figure.asteriskTip, "priority-slice-placeholder")} className="ifai-term partial-figure-mark">
          {PARTIAL_MARK}
        </span>
      ) : null}
      {item.why.slice(at + marked!.length)}
    </>
  );
}
