"use client";

import type { CanvasSpecWithViews } from "@/lib/canvas-sdk/canvas-views";
import type { CanvasShellState } from "@/lib/canvas-sdk/useCanvasShellState";
import { parseTooltipRows, TOOLTIP_ROWS_ATTR } from "@/lib/canvas-sdk/tooltip-content";
import { useDefinitionTooltips } from "@/lib/canvas-sdk/useDefinitionTooltips";
import { useHoverFraming } from "@/lib/canvas-sdk/useHoverFraming";
import { bubbleHasSignals } from "@/lib/canvas-sdk/story/slot-bubble";
import { useCallback, useEffect, type MouseEvent as ReactMouseEvent } from "react";
import { flushSync } from "react-dom";

type HoverFramingOptions = Parameters<typeof useHoverFraming>[0];

type Args = {
  spec: CanvasSpecWithViews;
  iom: boolean;
  s: CanvasShellState;
  graphColumnLayout: boolean;
  pan: HoverFramingOptions["pan"];
  panBy: HoverFramingOptions["panBy"];
  frameOverview: HoverFramingOptions["frameOverview"];
  settleMs: number;
};

/**
 * Node and definition tooltips, and the hovered data spoke whose story the column shows.
 * Split from CanvasShell without behavior change.
 */
export function useCanvasShellTooltips({ spec, iom, s, graphColumnLayout, pan, panBy, frameOverview, settleMs }: Args) {
  const { tourActiveRef, tourSuspendedRef, activeSpokeRef, canvasBodyRef, columnLayoutRef, tooltipRef, viewportRef } = s;
  const { activeSpoke, panelView, panelLayout, tourActive, spokeStoryShown, setSpokeStoryShown, setStoryBubbleId, setInspectedBubbleId } = s;

  const showTooltip = useCallback(
    (evt: ReactMouseEvent, title: string, desc: string, hasMoreInfo = true) => {
      if (tourActiveRef.current && !tourSuspendedRef.current) return;
      if (activeSpokeRef.current) return;
      const host = canvasBodyRef.current;
      if (!host) return;
      const hostRect = host.getBoundingClientRect();
      const eventTarget = evt.currentTarget;
      const nodeId =
        eventTarget instanceof Element
          ? (eventTarget.closest("[data-graph-node-id]") ?? eventTarget).getAttribute("data-graph-node-id")
          : null;
      const example = nodeId === "spoke-fixes" || nodeId === "spoke-roadmap";

      if (columnLayoutRef.current) {
        const target = evt.currentTarget;
        if (!(target instanceof Element)) return;
        const node = target.closest(".graph-node") ?? target;
        // The rail hides spoke halos; the soft shadow and the hub's halo reach past their circles.
        const edge = node.querySelector(":scope > .hub-halo-edge, :scope > .node-inner > .node-circle") ?? node;
        const nodeRect = edge.getBoundingClientRect();
        tooltipRef.current?.show(
          { title, desc, hasMoreInfo, example, anchor: "column-right" },
          nodeRect.right - hostRect.left + 14,
          nodeRect.top - hostRect.top + nodeRect.height / 2,
        );
      } else {
        // Nudge toward the pointer; CSS lifts the box by its height + a small gap.
        tooltipRef.current?.show(
          { title, desc, hasMoreInfo, example, anchor: "cursor" },
          evt.clientX - hostRect.left + 10,
          evt.clientY - hostRect.top + 10,
        );
      }
    },
    [activeSpokeRef, canvasBodyRef, columnLayoutRef, tooltipRef, tourActiveRef, tourSuspendedRef],
  );

  const hideTooltip = useCallback(() => {
    tooltipRef.current?.hide();
  }, [tooltipRef]);

  useEffect(() => {
    if (activeSpoke || panelView === "command") hideTooltip();
  }, [activeSpoke, hideTooltip, panelView]);

  const frameHoveredBubble = useHoverFraming({
    spec,
    enabled: iom && !activeSpoke && panelView !== "command" && panelLayout === "hidden" && !tourActive && !graphColumnLayout,
    slotsVisible: spokeStoryShown,
    viewportRef,
    pan,
    panBy,
    frameOverview,
    settleMs,
  });

  const inspectBubble = useCallback((nodeId: string) => {
    // Hover updates otherwise wait for the next task, a frame after the pointer arrived.
    const hasSlots = bubbleHasSignals(spec, nodeId);
    flushSync(() => {
      setInspectedBubbleId(nodeId);
      setSpokeStoryShown(hasSlots);
      // A data spoke's story stays after the hover ends; Summary, Roadmap and Action Items
      // return the column to Summary (Brian Magazu, 10 Dec 2026).
      setStoryBubbleId(hasSlots ? nodeId : null);
    });
    if (hasSlots) frameHoveredBubble(nodeId);
  }, [frameHoveredBubble, setSpokeStoryShown, setStoryBubbleId, setInspectedBubbleId, spec]);

  // Opening a spoke panel, or returning from one, leaves no bubble hovered or focused.
  useEffect(() => {
    setSpokeStoryShown(false);
    setStoryBubbleId(null);
  }, [activeSpoke, setSpokeStoryShown, setStoryBubbleId]);

  // A click outside every bubble and the story column ends the hover (the map slides back,
  // the satellites close); the column keeps the spoke's story (Brian Magazu, 10 Dec 2026).
  useEffect(() => {
    if (!spokeStoryShown) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest(".graph-node")) return;
      if (target.closest("[data-story-column], .estimate-trail")) return;
      setSpokeStoryShown(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [spokeStoryShown, setSpokeStoryShown]);

  const showDefinitionTooltip = useCallback((target: Element) => {
    if (tourActiveRef.current && !tourSuspendedRef.current) return;
    const title =
      target.getAttribute("data-ifai-tooltip-title")?.trim() ||
      target.textContent?.trim() ||
      "";
    const desc = target.getAttribute("data-ifai-tooltip-desc")?.trim() ?? "";
    if (!desc) return;
    const rect = target.getBoundingClientRect();
    tooltipRef.current?.show(
      { title, desc, hasMoreInfo: false, anchor: "definition", rows: parseTooltipRows(target.getAttribute(TOOLTIP_ROWS_ATTR)), inStory: Boolean(target.closest("[data-story-column]")) },
      rect.left + rect.width / 2,
      rect.top,
      { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
    );
  }, [tooltipRef, tourActiveRef, tourSuspendedRef]);

  const definitionTooltipsBlocked = useCallback(
    () => tourActiveRef.current && !tourSuspendedRef.current,
    [tourActiveRef, tourSuspendedRef],
  );

  useDefinitionTooltips({
    enabled: true,
    isBlocked: definitionTooltipsBlocked,
    onShow: showDefinitionTooltip,
    onHide: hideTooltip,
  });

  return { showTooltip, hideTooltip, inspectBubble };
}
