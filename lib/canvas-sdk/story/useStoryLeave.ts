"use client";

import { useEffect, useRef } from "react";

/** A short grace, so a reader moving from the spoke into the column keeps the hover. */
const LEAVE_MS = 350;
/** Pointer travel that counts as the reader moving, not the map sliding under a still cursor. */
const TRAVEL = 6;

/**
 * Brian Magazu, 10 Dec 2026 (replacing the 8 Dec rule that returned to Summary on leave): a data
 * spoke's story stays in the column after the pointer leaves the spoke, so the reader can move to
 * the column and use its tooltips, links and the Ask pill. Hovering Summary, Roadmap or Action
 * Items, or another data spoke, changes the story (useCanvasShellTooltips); Escape returns to
 * Summary, unless it is closing a trail or dialog the column opened.
 *
 * Leaving still ends the hover itself (`onLeave`): the satellites close and the map slides back
 * (useHoverFraming). The hover stays while the pointer is on a bubble, on the column or on a
 * trail or dialog the column opened, and while keyboard focus is on one.
 */
export function useStoryLeave({ hovering, kept, onLeave, onReset }: { hovering: boolean; kept: boolean; onLeave: () => void; onReset: () => void }) {
  const timer = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const leave = useRef(onLeave);
  const reset = useRef(onReset);
  useEffect(() => {
    leave.current = onLeave;
    reset.current = onReset;
  }, [onLeave, onReset]);

  useEffect(() => {
    if (!hovering) return;
    last.current = null;
    const keep = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest(".graph-node, [data-story-column], .node-tooltip, [data-estimate-trail-layer], dialog[open]"));
    const later = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        leave.current();
      }, LEAVE_MS);
    };
    const onMove = (event: PointerEvent) => {
      const prev = last.current;
      last.current = { x: event.clientX, y: event.clientY };
      if (keep(event.target)) {
        window.clearTimeout(timer.current);
        timer.current = 0;
        return;
      }
      if ((prev && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < TRAVEL) || timer.current) return;
      later();
    };
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
      window.clearTimeout(timer.current);
      if (!keep(event.target)) leave.current();
    };
    const onOut = (event: PointerEvent) => {
      // The pointer left the window.
      if (!event.relatedTarget) later();
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerout", onOut);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerout", onOut);
    };
  }, [hovering]);

  useEffect(() => {
    if (!kept) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-estimate-trail-layer], dialog[open]")) return;
      reset.current();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [kept]);
}
