"use client";

import type { NodeTooltipHandle } from "@/lib/canvas-sdk/NodeTooltip";
import { parseTooltipRows, TOOLTIP_ROWS_ATTR } from "@/lib/canvas-sdk/tooltip-content";
import { useDefinitionTooltips } from "@/lib/canvas-sdk/useDefinitionTooltips";
import { useCallback, useEffect, useRef } from "react";

const never = () => false;

/**
 * The canvas's definition tooltips, once for every Combo page: hovering or focusing any
 * `.ifai-term[data-ifai-tooltip-desc]` (panel glossary marks, the data-freshness label, figures)
 * shows the shared NodeTooltip box, placed and flipped the same way CanvasShell places it.
 */
export function useComboTooltips() {
  const tooltipRef = useRef<NodeTooltipHandle>(null);

  const onShow = useCallback((target: Element) => {
    const title = target.getAttribute("data-ifai-tooltip-title")?.trim() || target.textContent?.trim() || "";
    const desc = target.getAttribute("data-ifai-tooltip-desc")?.trim() ?? "";
    if (!desc) return;
    const rect = target.getBoundingClientRect();
    tooltipRef.current?.show(
      { title, desc, hasMoreInfo: false, anchor: "definition", rows: parseTooltipRows(target.getAttribute(TOOLTIP_ROWS_ATTR)) },
      rect.left + rect.width / 2,
      rect.top,
      { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
    );
  }, []);

  const onHide = useCallback(() => tooltipRef.current?.hide(), []);

  useDefinitionTooltips({ enabled: true, isBlocked: never, onShow, onHide });

  // The box is fixed to the viewport, so a page scroll would leave it behind its term.
  useEffect(() => {
    window.addEventListener("scroll", onHide, { passive: true });
    return () => window.removeEventListener("scroll", onHide);
  }, [onHide]);

  return tooltipRef;
}
