"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { fittedSatelliteClusters } from "@/lib/canvas-sdk/satellite-fit";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";

/**
 * ST-01 layout spike. Below this window width the Today column starts collapsed to its pill.
 * Candidate only: Brian Magazu has not set the width (ST-01 open decision).
 */
export const TODAY_COLLAPSE_WIDTH = 1366;

/** The column's right edge plus 16px clear: `.hub-slots` sits 18px in and is 268px wide (as useHoverFraming). */
export const TODAY_COLUMN_RIGHT = 302;

/** Room kept around every bubble and satellite, for its halo and label. */
const HALO = 30;

const STORAGE_KEY = "ifai-today-column";

type Size = { w: number; h: number; left: number };

/**
 * How far right the overview pans so no visible bubble sits under the column, in screen
 * pixels at the overview zoom. Panning only: the zoom, and so the text size, never changes.
 */
export function todayRestPan(spec: CanvasSpec, size: Size, columnRight = TODAY_COLUMN_RIGHT): number {
  const nodes = spec.nodes ?? [];
  if (!nodes.length || size.w <= 0 || size.h <= 0) return 0;
  const viewBox = spec.viewBox ?? { w: 1600, h: 1000 };
  const fit = Math.min(size.w / viewBox.w, size.h / viewBox.h);
  // Satellites show only while their bubble is hovered (the hover slide clears them), so at rest
  // the main bubbles are what must sit clear of the column.
  const { groups } = fittedSatelliteClusters(spec);
  const satelliteIds = new Set(groups.flatMap((group) => group.nodes.map((node) => node.id)));
  const circles = nodes.filter((node) => !satelliteIds.has(node.id));
  const minX = Math.min(...circles.map((c) => c.x - c.r - HALO));
  const left = (size.w - viewBox.w * fit) / 2 + minX * fit;
  return Math.max(0, Math.ceil(columnRight - size.left - left));
}

function readStored(): boolean | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "open" ? true : value === "closed" ? false : null;
  } catch {
    return null;
  }
}

/** Open or collapsed: the viewer's last choice, else open at or above the collapse width. Null before mount. */
export function useTodayOpen(): [boolean | null, () => void] {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    // The window width and storage are only known in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(readStored() ?? window.innerWidth >= TODAY_COLLAPSE_WIDTH);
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
 * Keeps the overview's rest position clear of the open column. The camera's overview reads
 * the offset set here; when the needed pan changes while the map is at rest, the map pans there.
 */
export function useTodayRest({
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
  open: boolean;
  atRest: boolean;
  frameOverview: () => void;
  frameOverviewInstant: () => void;
}) {
  const [size, setSize] = useState<Size>({ w: 0, h: 0, left: 0 });
  const placed = useRef(false);
  const applied = useRef(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => setSize({ w: viewport.clientWidth, h: viewport.clientHeight, left: viewport.offsetLeft });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewportRef]);

  const dx = open ? todayRestPan(spec, size) : 0;

  useEffect(() => {
    // The first placement happens at load, so it does not slide in; a later one (collapse, resize) slides.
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

/** The column's open state and the map's rest pan, together, for CanvasShell. */
export function useTodayColumn({
  shown,
  slotsVisible,
  ...rest
}: Omit<Parameters<typeof useTodayRest>[0], "open" | "atRest"> & { shown: boolean; slotsVisible: boolean }): [boolean | null, () => void] {
  const [open, toggle] = useTodayOpen();
  useTodayRest({ ...rest, open: shown && open === true, atRest: shown && !slotsVisible });
  return [open, toggle];
}
