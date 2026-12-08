"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EstimateTrail } from "@/components/v3/live/estimates/EstimateTrail";
import type { EstimateResult } from "@/lib/estimates/types";

/** A figure that opens its inputs, sources and formula in the shared trail drawer (X-11). */
export function TrailButton({ result, children, testId }: { result: EstimateResult; children: ReactNode; testId: string }) {
  const [host, setHost] = useState<Element | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setHost(null);
    ref.current?.focus();
  }, []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="estimate-trail-trigger progress-trail-trigger"
        onClick={() => setHost(ref.current?.closest(".ifai-canvas") ?? document.body)}
        aria-haspopup="dialog"
        aria-expanded={host != null}
        data-progress-trail={testId}
      >
        {children}
      </button>
      {host ? createPortal(<EstimateTrail result={result} onClose={close} />, host) : null}
    </>
  );
}
