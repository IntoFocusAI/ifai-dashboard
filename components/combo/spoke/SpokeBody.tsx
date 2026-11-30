"use client";

import { useRef, type ReactNode } from "react";
import { usePanelInteractions } from "@/lib/canvas-sdk/panel-interactions";

type Props = {
  body: ReactNode | string;
  spokeId: string;
  tabIdx: number;
  storageKey: string;
  glossary?: Record<string, string>;
  onOpen: (spokeId: string, subTab?: string) => void;
  tabName: string;
};

/**
 * The tab content, exactly as the canvas panel renders it. `.drilldown-body` keeps the panel's
 * content rules; the delegated wiring (deep links, filters, stars, explainers, glossary) is the
 * canvas's own hook with the canvas's storage key and scope string.
 */
export function SpokeBody({ body, spokeId, tabIdx, storageKey, glossary, onOpen, tabName }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null);

  usePanelInteractions({
    bodyRef,
    onOpen,
    storageKey,
    scope: `${spokeId}:${tabIdx}:spoke`,
    glossary,
  });

  const props = {
    ref: bodyRef,
    className: "drilldown-body combo-spoke-body",
    role: "tabpanel" as const,
    id: `combo-spoke-panel-${spokeId}`,
    "aria-label": tabName,
    "data-combo-spoke-body": `${spokeId}:${tabIdx}`,
  };

  return (
    <section className="combo-card combo-spoke-card">
      {typeof body === "string" ? (
        <div {...props} dangerouslySetInnerHTML={{ __html: body }} />
      ) : (
        <div {...props}>
          {body}
        </div>
      )}
    </section>
  );
}
