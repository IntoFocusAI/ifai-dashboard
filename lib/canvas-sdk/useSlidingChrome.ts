"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Slide-on / slide-off chrome (guided tour, zoom HUD, etc.). */
export function useSlidingChrome(
  open: boolean,
  exiting: boolean,
  onExitComplete: () => void,
) {
  const [mounted, setMounted] = useState(open);
  const [onScreen, setOnScreen] = useState(false);
  const onScreenRef = useRef(false);
  useEffect(() => {
    onScreenRef.current = onScreen;
  }, [onScreen]);

  useEffect(() => {
    if (!open || exiting) return;
    setMounted(true);
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setOnScreen(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [open, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setOnScreen(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [exiting]);

  const exitCompleteRef = useRef(onExitComplete);
  useEffect(() => {
    exitCompleteRef.current = onExitComplete;
  }, [onExitComplete]);

  useEffect(() => {
    if (open && !exiting) return;
    if (!open && !exiting) setOnScreen(false);
    // The slide-off transition normally unmounts (onTransitionEnd). When it never runs, for
    // example a panel already open on first paint, finish here after it would have ended so
    // hidden controls never stay in the page or the tab order.
    const timer = window.setTimeout(
      () => {
        setMounted(false);
        if (exiting) exitCompleteRef.current();
      },
      onScreenRef.current ? 700 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [open, exiting]);

  const onTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.propertyName !== "transform") return;
      if (onScreen) return;
      if (exiting) onExitComplete();
      setMounted(false);
    },
    [exiting, onExitComplete, onScreen],
  );

  return { mounted, onScreen, onTransitionEnd };
}
