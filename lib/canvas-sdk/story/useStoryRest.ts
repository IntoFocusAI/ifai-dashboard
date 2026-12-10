"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { fittedSatelliteClusters } from "@/lib/canvas-sdk/satellite-fit";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";

/**
 * ST-01 (from the PR 416 layout spike). Below this window width the column starts folded to its
 * "This week" pill. 0 means it opens at every width: the open column and the map both fit at
 * 1280x720 (Brian Magazu, 8 Dec 2026: try to fit first, fold below 1366 px only if it cannot).
 */
export const STORY_FOLD_BELOW = 0;

/** The column's right edge plus 16px clear: it sits 18px in and is 320px wide (Brian Magazu, 9 Dec 2026). useHoverFraming reads it. */
export const STORY_COLUMN_RIGHT = 354;

/** On laptop windows (1280 to 1439 px wide) the column content is 290px, so its right edge plus clear is 324 (Brian Magazu, 10 Dec 2026). Keep in step with story-column.css. */
export const STORY_COLUMN_RIGHT_LAPTOP = 324;

/** The open column's right edge plus clear for a window width: laptop windows get the narrower column. */
export function storyColumnRight(windowWidth: number): number {
  return windowWidth >= 1280 && windowWidth < 1440 ? STORY_COLUMN_RIGHT_LAPTOP : STORY_COLUMN_RIGHT;
}

/** Room kept around every bubble, for its halo and label. */
const HALO = 30;

const STORAGE_KEY = "ifai-story-column";

type Size = { w: number; h: number; left: number; win?: number };

/**
 * How far the overview pans, in screen pixels at the overview zoom, so the main bubbles sit
 * centered in the free area: from the open column's right edge to the viewport's right edge, or
 * the whole viewport when the column is folded (pass columnRight 0). When the bubbles are wider
 * than that area, they keep clear of the column and run toward the right edge instead.
 * Panning only: the zoom, and so the text size, never changes. Satellites show only while their
 * bubble is hovered, and the hover framing keeps them clear (useHoverFraming).
 */
export function storyRestPan(spec: CanvasSpec, size: Size, columnRight = size.win ? storyColumnRight(size.win) : STORY_COLUMN_RIGHT): number {
  const nodes = spec.nodes ?? [];
  if (!nodes.length || size.w <= 0 || size.h <= 0) return 0;
  const viewBox = spec.viewBox ?? { w: 1600, h: 1000 };
  const fit = Math.min(size.w / viewBox.w, size.h / viewBox.h);
  const { groups } = fittedSatelliteClusters(spec);
  const satelliteIds = new Set(groups.flatMap((group) => group.nodes.map((node) => node.id)));
  const circles = nodes.filter((node) => !satelliteIds.has(node.id));
  const offset = (size.w - viewBox.w * fit) / 2;
  const left = offset + Math.min(...circles.map((c) => c.x - c.r - HALO)) * fit;
  const right = offset + Math.max(...circles.map((c) => c.x + c.r + HALO)) * fit;
  const freeLeft = Math.max(0, columnRight - size.left);
  const centered = (freeLeft + size.w) / 2 - (left + right) / 2;
  const clear = columnRight > 0 ? freeLeft - left : -Infinity;
  return Math.round(Math.max(centered, clear));
}

function readStored(): boolean | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "open" ? true : value === "closed" ? false : null;
  } catch {
    return null;
  }
}

/** Open or folded: the viewer's last choice, else open at or above the fold width. Null before mount. */
export function useStoryOpen(): [boolean | null, () => void] {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    // The window width and storage are only known in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(readStored() ?? window.innerWidth >= STORY_FOLD_BELOW);
  }, []);
  const toggle = useCallback(() => {
    setOpen((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "open" : "closed");
      } catch {
        // Storage blocked: the choice lasts for this page only.
      }
      return next;
    });
  }, []);
  return [open, toggle];
}

/**
 * Keeps the overview's rest position clear of the open column. The camera's overview reads the
 * offset set here; when the needed pan changes while the map is at rest, the map pans there.
 */
export function useStoryRest({
  spec,
  viewportRef,
  setRestOffset,
  open,
  atRest,
  frameOverview,
  frameOverviewInstant,
}: {
  spec: CanvasSpec;
  viewportRef: RefObject<HTMLDivElement | null>;
  setRestOffset: (x: number) => void;
  /** Null until the viewer's stored choice is read: nothing is placed before then. */
  open: boolean | null;
  atRest: boolean;
  frameOverview: () => void;
  frameOverviewInstant: () => void;
}) {
  const [size, setSize] = useState<Size>({ w: 0, h: 0, left: 0 });
  const placed = useRef(false);
  const applied = useRef(0);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => setSize({ w: viewport.clientWidth, h: viewport.clientHeight, left: viewport.offsetLeft, win: window.innerWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewportRef]);

  // Folded: centered on the full width (the fold slides there).
  const dx = open === null ? null : storyRestPan(spec, size, open ? undefined : 0);

  useLayoutEffect(() => {
    // The first placement happens at load, so it does not slide in; a later one (fold, resize) slides.
    if (dx === null) return;
    const first = !placed.current;
    if (size.w > 0) placed.current = true;
    if (applied.current === dx) return;
    applied.current = dx;
    setRestOffset(dx);
    if (!atRest) return;
    if (first) frameOverviewInstant();
    else frameOverview();
  }, [atRest, dx, frameOverview, frameOverviewInstant, setRestOffset, size.w]);
}
