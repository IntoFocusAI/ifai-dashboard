"use client";

import { useCallback, useEffect, useLayoutEffect, type RefObject } from "react";

/** Room kept below the column's last row (the expert row), inside the visible viewport. */
export const STORY_FIT_MARGIN = 8;

/** On a muted analysis line the column may drop; its value is the line's priority, 1 highest. */
export const FIT_LINE_ATTR = "data-story-fit-line";
/** On a dropped line, and on the lines' container once every line in it is dropped. */
export const DROPPED_ATTR = "data-story-dropped";

/**
 * Which lines to drop, lowest priority first, so the column ends inside the limit.
 * `bottomWith(dropped)` returns the column's bottom edge with those lines dropped.
 * Pure, so the unit test can drive it with made-up heights.
 */
export function linesToDrop<T>(linesByPriority: T[], limit: number, bottomWith: (dropped: T[]) => number): T[] {
  const dropped: T[] = [];
  for (let i = linesByPriority.length - 1; i >= 0 && bottomWith(dropped) > limit; i -= 1) dropped.push(linesByPriority[i]);
  return dropped;
}

function setDropped(el: Element, dropped: boolean) {
  if (dropped) el.setAttribute(DROPPED_ATTR, "");
  else el.removeAttribute(DROPPED_ATTR);
}

/**
 * ALWAYS FIT (Brian Magazu, 10 Dec 2026): the one or two muted analysis lines above the card are
 * optional, ranked by priority. The column is measured in the browser and the lowest-priority
 * lines drop until the whole column, head row through expert row, ends inside the visible
 * viewport. The headline, card, dollar strip, action and expert row never drop. Measured again on
 * every render, on a window resize and when the column's size changes (a figure loads, a font).
 * Lines drop by attribute, not React state, so a measure never re-renders the column.
 */
export function useStoryFit(columnRef: RefObject<HTMLElement | null>) {
  const fit = useCallback(() => {
    const column = columnRef.current;
    if (!column) return;
    const lines = [...column.querySelectorAll(`[${FIT_LINE_ATTR}]`)].sort(
      (a, b) => Number(a.getAttribute(FIT_LINE_ATTR)) - Number(b.getAttribute(FIT_LINE_ATTR)),
    );
    const boxes = [...new Set(lines.map((line) => line.parentElement))].filter((el): el is HTMLElement => el !== null);
    const apply = (dropped: Element[]) => {
      for (const line of lines) setDropped(line, dropped.includes(line));
      for (const box of boxes) setDropped(box, [...box.querySelectorAll(`[${FIT_LINE_ATTR}]`)].every((line) => dropped.includes(line)));
    };
    const drop = linesToDrop(lines, window.innerHeight - STORY_FIT_MARGIN, (dropped) => {
      apply(dropped);
      return column.getBoundingClientRect().bottom;
    });
    apply(drop);
    column.setAttribute("data-story-dropped-lines", drop.map((line) => line.getAttribute("data-story-figure") ?? "").join(" "));
  }, [columnRef]);

  // Every render (a new story, a figure that changed), before paint, so nothing clips for a frame.
  useLayoutEffect(() => {
    fit();
  });

  useEffect(() => {
    const column = columnRef.current;
    if (!column) return;
    let frame = 0;
    // A size change from inside the column (a figure loads, a font) is measured on the next
    // frame, so the measure never resizes the column inside the observer's own callback.
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fit);
    });
    observer.observe(column);
    window.addEventListener("resize", fit);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [columnRef, fit]);
}
