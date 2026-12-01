"use client";

import "@/components/v3/live/estimates/estimate-trail.css";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { EstimateTrail } from "@/components/v3/live/estimates/EstimateTrail";
import { coverageShortText } from "@/components/v3/live/estimates/trail-copy";
import { PARTIAL_MARK } from "@/lib/fender-canvas/canvas-reads";
import type { PriorityItem } from "@/lib/canvas-sdk/types";
import type { EstimateResult } from "@/lib/estimates/types";

type WhyFigure = NonNullable<PriorityItem["whyFigure"]>;

/** The figure's text, with the range in its tooltip when it has one. */
function FigureText({ figure }: { figure: WhyFigure }) {
  return (
    <span {...figureTipAttrs("Analyst estimate", figure.rangeTip, "priority-slice-range")} data-priority-range={figure.rangeTip ?? undefined}>
      {figure.text}
    </span>
  );
}

/** X-11: the monthly dollar as a button that opens its inputs, sources and formula. */
function TrailFigure({ figure, trail }: { figure: WhyFigure; trail: EstimateResult }) {
  // The drawer holds paragraphs, so it renders outside the card's reason paragraph, in the Priorities
  // panel, where it sits below the header as the trail does on every tab.
  const [host, setHost] = useState<Element | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setHost(null);
    ref.current?.focus();
  }, []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="estimate-trail-trigger priority-trail-trigger"
        onClick={() => setHost(ref.current?.closest(".command-center, .ifai-canvas") ?? document.body)}
        aria-haspopup="dialog"
        aria-expanded={host != null}
        data-estimate-trigger={trail.lineId}
        data-priority-trail=""
        style={{ display: "inline", font: "inherit", fontWeight: 600, textDecoration: "underline dotted", textUnderlineOffset: 3 }}
      >
        <FigureText figure={figure} />
      </button>
      {host ? createPortal(<EstimateTrail result={trail} onClose={close} />, host) : null}
    </>
  );
}

/**
 * A Priorities card's reason. Its analyst estimate opens the estimate's trail (X-11). A range-only
 * one shows its mid, with the range in the figure's tooltip and the brand sales placeholder in its
 * asterisk's (Brian Magazu, 30 Nov 2026).
 */
export function PriorityWhy({ item }: { item: Pick<PriorityItem, "why" | "whyFigure"> }) {
  const figure = item.whyFigure;
  const marked = figure ? `${figure.text}${figure.asteriskTip ? PARTIAL_MARK : ""}` : null;
  const at = figure && marked ? item.why.indexOf(marked) : -1;
  if (!figure || at < 0) return <>{item.why}</>;
  return (
    <>
      {item.why.slice(0, at)}
      {figure.trail ? <TrailFigure figure={figure} trail={figure.trail} /> : <FigureText figure={figure} />}
      {!figure.asteriskTip && figure.trail?.asterisk ? (
        // X-25: a line priced on part of its listings carries the asterisk its Action Items row shows.
        <span {...figureTipAttrs("Partial coverage", coverageShortText(figure.trail.trail), "priority-line-partial")} className="ifai-term partial-figure-mark">
          {PARTIAL_MARK}
        </span>
      ) : null}
      {figure.asteriskTip ? (
        <span {...figureTipAttrs("Brand sales placeholder", figure.asteriskTip, "priority-slice-placeholder")} className="ifai-term partial-figure-mark">
          {PARTIAL_MARK}
        </span>
      ) : null}
      {item.why.slice(at + marked!.length)}
    </>
  );
}
