"use client";

import { useEffect, useRef } from "react";

/** A short grace, so a reader moving from the spoke into the column keeps the spoke's story. */
const LEAVE_MS = 350;
/** Pointer travel that counts as the reader moving, not the map sliding under a still cursor. */
const TRAVEL = 6;

/**
 * Brian Magazu, 8 Dec 2026 (answer 6): the column returns to Summary when the pointer leaves the
 * spoke. The spoke's story stays while the pointer is on a bubble, on the column itself or on a
 * trail or dialog the column opened, and while keyboard focus is on one; Escape returns to
 * Summary at once, unless it is closing such a trail or dialog.
 */
export function useStoryLeave({ active, onLeave }: { active: boolean; onLeave: () => void }) {
  const timer = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const leave = useRef(onLeave);
  useEffect(() => {
    leave.current = onLeave;
  }, [onLeave]);

  useEffect(() => {
    if (!active) return;
    last.current = null;
    const keep = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest(".graph-node, [data-story-column], .node-tooltip, [data-estimate-trail-layer], dialog[open]"));
    const onMove = (event: PointerEvent) => {
      const prev = last.current;
      last.current = { x: event.clientX, y: event.clientY };
      if (keep(event.target)) {
        window.clearTimeout(timer.current);
        timer.current = 0;
        return;
      }
      if ((prev && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < TRAVEL) || timer.current) return;
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        leave.current();
      }, LEAVE_MS);
    };
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
      window.clearTimeout(timer.current);
      if (!keep(event.target)) leave.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-estimate-trail-layer], dialog[open]")) return;
      leave.current();
    };
    const onOut = (event: PointerEvent) => {
      // The pointer left the window.
      if (event.relatedTarget) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        leave.current();
      }, LEAVE_MS);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerout", onOut);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerout", onOut);
    };
  }, [active]);
}
