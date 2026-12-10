"use client";

import { useCallback, useEffect, useMemo, useRef, type MutableRefObject, type RefObject } from "react";
import { clearOfBoxes, clearShare, hoverSlide, meetsBoxes, slideTimeShare, type Box } from "@/lib/canvas-sdk/hover-frame";
import { fittedSatelliteClusters, groupBounds } from "@/lib/canvas-sdk/satellite-fit";
import { storyColumnRight } from "@/lib/canvas-sdk/story/useStoryRest";
import type { CanvasNode, CanvasSpec } from "@/lib/canvas-sdk/types";

/** Pointer travel that counts as the reader moving on, not the map sliding under a still cursor. */
const POINTER_TRAVEL = 6;
/** A hover must rest this long before the map slides, so a quick click lands where it was aimed. */
const DWELL_MS = 350;
/** On the viewport while satellites must stay hidden (iom-theme.css). */
const HELD_CLASS = "satellites-held";
/** A left group closes 2 s after the pointer leaves (CanvasGraph holdGroup) and then fades. */
const AFTER_LEAVE_MS = 2700;
/** The map controls the hovered group keeps clear of: the Guided tour pill and the zoom buttons, while on screen. */
const CONTROLS = ".tour-launcher.map-chrome-onscreen, .canvas-hud-controls.map-chrome-onscreen";

/**
 * Hovering or focusing a main bubble slides the map, only as far as needed, so that bubble and
 * its satellites sit clear of the story column (see hoverSlide). Leaving the spoke slides the map
 * back to rest.
 * The slide waits for a short hover rest and is cancelled by any click. A later slide also
 * waits for the camera to settle and for the pointer to move, so a bubble that lands under
 * a still cursor does not reframe the map again.
 * Satellites never cross the column (Brian Magazu, 10 Dec 2026): a group that would reach it
 * stays hidden until the slide has carried it clear, and every satellite hides while the map
 * slides back toward the column.
 * The map controls at the bottom right are kept clear the same way (Brian Magazu, 10 Dec 2026):
 * the slide goes further up or left when a circle would sit on them, and a group that would
 * reach them stays hidden until the slide has carried it clear.
 */
export function useHoverFraming({
  spec,
  enabled,
  slotsVisible,
  viewportRef,
  pan,
  panBy,
  frameOverview,
  settleMs,
}: {
  spec: CanvasSpec;
  enabled: boolean;
  slotsVisible: boolean;
  viewportRef: RefObject<HTMLDivElement | null>;
  pan: MutableRefObject<{ scale: number; x: number; y: number }>;
  panBy: (dx: number, dy: number) => void;
  frameOverview: () => void;
  settleMs: number;
}) {
  const groups = useMemo(() => fittedSatelliteClusters(spec).groups, [spec]);
  const mains = useMemo(() => {
    const satellites = new Set(groups.flatMap((group) => group.nodes.map((node) => node.id)));
    const circles = (spec.nodes ?? []).filter((node) => !satellites.has(node.id));
    return circles.reduce<Box>(
      (box, c) => ({
        minX: Math.min(box.minX, c.x - c.r - 40),
        minY: Math.min(box.minY, c.y - c.r - 40),
        maxX: Math.max(box.maxX, c.x + c.r + 40),
        maxY: Math.max(box.maxY, c.y + c.r + 40),
      }),
      { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    );
  }, [groups, spec.nodes]);
  const framed = useRef<{ id: string; at: number; x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const dwell = useRef(0);
  const release = useRef(0);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) window.clearTimeout(dwell.current);
  }, [enabled]);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    const onDown = () => window.clearTimeout(dwell.current);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.clearTimeout(dwell.current);
      window.clearTimeout(release.current);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, []);

  /** Screen boxes at the camera's target, and the room right of the open column and below the header. */
  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return null;
    const viewBox = spec.viewBox ?? { w: 1600, h: 1000 };
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    const fit = Math.min(w / viewBox.w, h / viewBox.h);
    const { scale, x, y } = pan.current;
    const toScreen = (box: Box): Box => ({
      minX: ((w - viewBox.w * fit) / 2 + box.minX * fit) * scale + x,
      maxX: ((w - viewBox.w * fit) / 2 + box.maxX * fit) * scale + x,
      minY: ((h - viewBox.h * fit) / 2 + box.minY * fit) * scale + y,
      maxY: ((h - viewBox.h * fit) / 2 + box.maxY * fit) * scale + y,
    });
    const header = parseFloat(getComputedStyle(viewport).getPropertyValue("--canvas-header-height")) || 64;
    // The folded column leaves the whole width; the open one keeps its right edge plus clear.
    const canvas = viewport.closest(".ifai-canvas");
    const columnOpen = Boolean(canvas?.querySelector("[data-story-column]"));
    const left = columnOpen ? Math.max(0, storyColumnRight(window.innerWidth) - viewport.offsetLeft) : 0;
    const origin = viewport.getBoundingClientRect();
    const controls = [...(canvas?.querySelectorAll(CONTROLS) ?? [])]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r): Box => ({ minX: r.left - origin.left, maxX: r.right - origin.left, minY: r.top - origin.top, maxY: r.bottom - origin.top }));
    return { toScreen, controls, room: { left, top: header, right: w, bottom: h } };
  }, [pan, spec.viewBox, viewportRef]);

  /** The hovered bubble's circles and its satellites' circles, each its own box. */
  const circlesOf = useCallback(
    (node: CanvasNode) =>
      [node, ...(groups.find((group) => group.parent.id === node.id)?.nodes ?? [])].map((c) => ({ minX: c.x - c.r, maxX: c.x + c.r, minY: c.y - c.r, maxY: c.y + c.r })),
    [groups],
  );

  /**
   * The group's circles reach the column, taken as a full-height strip so every story height is
   * covered, or sit on a map control.
   */
  const isBlocked = useCallback(
    (nodeId: string) => {
      const node = spec.nodes?.find((item) => item.id === nodeId);
      const m = measure();
      if (!node || !m) return false;
      if (m.room.left > 0 && m.toScreen(groupBounds(groups, node, 0)).minX < m.room.left) return true;
      return meetsBoxes(circlesOf(node).map(m.toScreen), m.controls);
    },
    [circlesOf, groups, measure, spec.nodes],
  );

  /** Hide every satellite now; show them again after `ms`, or only on a later release when null. */
  const holdSatellites = useCallback(
    (ms: number | null) => {
      const viewport = viewportRef.current;
      window.clearTimeout(release.current);
      if (!viewport) return;
      viewport.classList.add(HELD_CLASS);
      if (ms !== null) release.current = window.setTimeout(() => viewport.classList.remove(HELD_CLASS), ms);
    },
    [viewportRef],
  );

  const releaseSatellites = useCallback(() => {
    window.clearTimeout(release.current);
    viewportRef.current?.classList.remove(HELD_CLASS);
  }, [viewportRef]);

  const slide = useCallback(
    (nodeId: string) => {
      const node = spec.nodes?.find((item) => item.id === nodeId);
      const m = measure();
      if (!enabledRef.current || !node || !m) return;
      const group = m.toScreen(groupBounds(groups, node));
      const circles = circlesOf(node).map(m.toScreen);
      const { dx, dy } = clearOfBoxes(hoverSlide(group, m.toScreen(mains), m.room), circles, group, m.room, m.controls);
      const moved = dx !== 0 || dy !== 0;
      const held = viewportRef.current?.classList.contains(HELD_CLASS) ?? false;
      // How far the circles reach into the column before the slide (the camera then carries them clear).
      const reach = m.room.left - m.toScreen(groupBounds(groups, node, 0)).minX;
      const share = Math.max(reach > 0 && dx > 0 ? reach / dx : 0, clearShare(circles, m.controls, dx, dy));
      if (moved) panBy(dx, dy);
      // The group shows once the camera has carried it clear; a group that cannot clear stays hidden.
      if (!isBlocked(nodeId)) {
        if (moved && held && share > 0) holdSatellites(Math.ceil(settleMs * slideTimeShare(share)) + 50);
        else releaseSatellites();
      }
      // Only a slide needs the settle and pointer-travel guard; a still map does not.
      framed.current = moved
        ? { id: nodeId, at: performance.now(), ...pointer.current }
        : { id: nodeId, at: -Infinity, x: Number.NaN, y: Number.NaN };
    },
    [circlesOf, isBlocked, groups, holdSatellites, mains, measure, panBy, releaseSatellites, settleMs, spec.nodes, viewportRef],
  );

  const frameBubble = useCallback(
    (nodeId: string) => {
      window.clearTimeout(dwell.current);
      if (!enabled) return;
      // Decided before the satellites render, so a group that would reach the column never shows there.
      const held = isBlocked(nodeId);
      if (held) holdSatellites(null);
      else releaseSatellites();
      const last = framed.current;
      if (last?.id === nodeId && !held) return;
      let wait = DWELL_MS;
      if (last) {
        const settling = settleMs - (performance.now() - last.at);
        const keyboard = document.activeElement?.matches?.(".graph-node:focus-visible") ?? false;
        const travel = Math.hypot(pointer.current.x - last.x, pointer.current.y - last.y);
        // A held group still slides, once the camera settles, so its satellites can show.
        if (!held && (settling > 0 || (!keyboard && travel < POINTER_TRAVEL))) return;
        wait = Math.max(wait, settling);
      }
      dwell.current = window.setTimeout(() => slide(nodeId), wait);
    },
    [isBlocked, enabled, holdSatellites, releaseSatellites, settleMs, slide],
  );

  useEffect(() => {
    if (slotsVisible) return;
    window.clearTimeout(dwell.current);
    if (!framed.current) {
      // Left before the slide: the held group stays hidden until it has closed where it is.
      if (viewportRef.current?.classList.contains(HELD_CLASS)) holdSatellites(AFTER_LEAVE_MS);
      return;
    }
    framed.current = null;
    if (!enabled) return releaseSatellites();
    // Sliding back toward the column: satellites still open hide first, until they have closed.
    holdSatellites(Math.max(settleMs, AFTER_LEAVE_MS));
    frameOverview();
  }, [enabled, frameOverview, holdSatellites, releaseSatellites, settleMs, slotsVisible, viewportRef]);

  return frameBubble;
}
