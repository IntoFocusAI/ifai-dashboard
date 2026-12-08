"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveAmazonFieldTotals, type AmazonFieldTotals } from "@/lib/fender-canvas/ai-readiness-lead";
import type { StockLossRead } from "@/lib/fender-canvas/minimal-metrics";
import { loadStockLossRows } from "@/lib/fender-canvas/stock-loss";
import type { CanvasMetricsRow } from "@/lib/fender-canvas/types";

/** The Out of Stock rows, read once for the Minimal slots with the tab's own loader. */
export function useStockLossRead(): StockLossRead {
  const [read, setRead] = useState<StockLossRead>({ phase: "loading" });
  useEffect(() => {
    let cancelled = false;
    loadStockLossRows().then(
      (next) => {
        if (cancelled) return;
        setRead(next.available ? { phase: "ready", rows: next.rows, populationCount: next.populationCount } : { phase: "error" });
      },
      () => {
        if (!cancelled) setRead({ phase: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return read;
}

/**
 * Amazon Specs field totals: the D-05 required-field totals the bundle puts on the metrics row
 * (lib/fender-canvas/required-field-metrics). Null when no listing was judged against a list; never
 * the spec check's own fixed fields.
 */
export function useAmazonFieldTotals(m: CanvasMetricsRow | null): AmazonFieldTotals | null {
  // Memoized: a fresh object each render changed the canvas spec's inputs, so every re-render
  // (each tour step, each hover) rebuilt the whole spec, about a second of main-thread work.
  return useMemo(() => (m ? resolveAmazonFieldTotals(m, null) : null), [m]);
}
