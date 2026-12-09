"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { setEvidenceFocus } from "@/lib/ai-search/evidence-focus";
import {
  getEvidenceReturn,
  startEvidenceReturn,
  subscribeEvidenceReturn,
  type EvidenceReturn,
} from "@/lib/canvas-sdk/evidence-return";
import "@/components/v3/live/evidence-return.css";

const none = () => null;

/** True for a click on an answer drawer's Close button (Run Details' SimulationEvidenceDrawer). */
function isDrawerClose(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const button = target.closest("button");
  return Boolean(button && button.closest(".ai-evidence-drawer") && button.textContent?.trim() === "Close");
}

/**
 * "Back to Head to head (Yamaha)" on a tab a deep link opened (lib/canvas-sdk/evidence-return.ts). It
 * sticks to the top of the panel, and closing the answer drawer goes back too, so the viewer is never
 * left on a one-row table with no way back. The panel's own link handler switches tab.
 */
export function EvidenceReturnBar() {
  const back = useSyncExternalStore(subscribeEvidenceReturn, getEvidenceReturn, none);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!back) return;
    const onClick = (event: MouseEvent) => {
      if (isDrawerClose(event.target)) window.setTimeout(() => button.current?.click(), 0);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [back]);

  if (!back) return null;
  return (
    <div className="evidence-return-bar" data-evidence-return="">
      <button
        ref={button}
        type="button"
        className="segmented-btn evidence-return-btn"
        data-ifai-open={back.spokeId}
        data-ifai-tab={back.tab}
        onClickCapture={() => returnTo(startEvidenceReturn())}
      >
        <span aria-hidden="true">←</span> Back to {back.label}
      </button>
    </div>
  );
}

function returnTo(back: EvidenceReturn | null) {
  if (back) setEvidenceFocus(back.focus);
}
