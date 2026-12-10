"use client";

import { useId, useState, type CSSProperties, type ReactNode } from "react";

/** Data attributes passed through to the callout ({"data-catalog-governance-explainer": ""}). */
type DataAttrs = { [key: `data-${string}`]: string };

/**
 * An explainer bubble in a hero band's notes column (X-36 round 3b, Brian Magazu 8 Dec 2026). Only
 * its question shows until the reader clicks it, so the explainer never makes its hero row taller
 * than the cards beside it. The body stays in the page while closed (hidden), so its wording and
 * tooltips are the same once opened. Used on every Catalog Health tab, the same for every client.
 * The toggle is not a `.ceo-callout-header`, so the panel's generic Show/Hide decoration
 * (lib/canvas-sdk/panel-interactions.ts) does not add a second control inside it.
 */
export function ExplainerCallout({
  question,
  children,
  attrs,
  style,
}: {
  question: ReactNode;
  children: ReactNode;
  attrs?: DataAttrs;
  style?: CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <div
      className="ceo-callout explainer-callout"
      data-explainer-open={open ? "true" : "false"}
      style={{ margin: 0, ...style }}
      {...attrs}
    >
      <button
        type="button"
        className="explainer-callout-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        data-explainer-toggle=""
        onClick={() => setOpen((value) => !value)}
      >
        <span>{question}</span>
        <svg className="retail-explore-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path
            d="M2.2 4.2 6 8l3.8-3.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div className="ceo-callout-body" id={bodyId} hidden={!open} data-explainer-body="">
        {children}
      </div>
    </div>
  );
}
