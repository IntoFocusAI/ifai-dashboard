"use client";

import { useMemo } from "react";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import { useCheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { usePriceMatches } from "@/components/v3/live/usePriceMatches";
import { useWithheldListings } from "@/components/v3/live/useWithheldListings";
import { monthText, READ_ERROR_TITLE, readErrorTip, wonBackTip } from "@/components/v3/live/progress/progress-copy";
import { FIX_ROW_LINES } from "@/lib/fender-canvas/action-items-fix-list";
import { closedLines, progressEntries, wonBack } from "@/lib/roadmap/progress";
import { useDoneProgress, type DoneProgressRead } from "@/lib/roadmap/progress-read";
import { formatInt } from "@/lib/fender-canvas/format";
import { priceMatchCounts, priceMatchesByListing, priceMatchScope, withoutIgnored } from "@/lib/fender-canvas/price-match";
import { withOfferSellers, withheldOfferSellers } from "@/lib/fender-canvas/withheld-offer-seller";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";
import { DollarCard, LedgerCard } from "@/lib/canvas-sdk/story/StoryParts";
import { SPOKE_TOTAL_LINES } from "@/lib/story/spoke-totals";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { roadmapSetAsideKey } from "@/lib/export/roadmap-csv";
import { stillOpenDollar } from "@/lib/story/dollars";
import type { StoryDollar } from "@/lib/story/types";

/**
 * Catalog Health's price-match row: suppressed listings where a store outside Amazon sells the
 * same product at Amazon's reference price, the same N of M the Suppressed Listings tab shows.
 */
export function PriceMatchFigure() {
  const withheld = useWithheldListings();
  const read = usePriceMatches();
  const ignore = useCheckSetAsides(SET_ASIDE_CHECKS.priceMatch, "Price matches");
  const counts = useMemo(() => {
    if (typeof read !== "object" || typeof withheld !== "object") return null;
    const scope = withOfferSellers(priceMatchScope(withheld.rows), withheldOfferSellers(read.sellers));
    return priceMatchCounts(withoutIgnored(priceMatchesByListing(scope, read.checks, read.matches), ignore.active));
  }, [read, withheld, ignore.active]);
  if (read === "loading" || withheld === "loading") return <PendingRing />;
  if (!counts || counts.total === 0) return <>Not available*</>;
  return (
    <>
      {formatInt(counts.matched)} of {formatInt(counts.total)}
    </>
  );
}

/** Summary's won back to date: Roadmap · Progress's read, rule and words (PR 423). $0 before any. */
function WonBackFigure({ read }: { read: DoneProgressRead }) {
  if (read.phase === "loading") return <PendingRing />;
  if (read.phase === "error") {
    return (
      <FigureTip title={READ_ERROR_TITLE} desc={readErrorTip(read.message)}>
        Not available*
      </FigureTip>
    );
  }
  const sum = wonBack(progressEntries(read.records, read.snapshots, () => null));
  return (
    <FigureTip title="Won back to date" desc={wonBackTip(sum)}>
      <span data-story-figure-text>{monthText(sum)}</span>
    </FigureTip>
  );
}

/**
 * Catalog Health's slim strip (Brian Magazu, 9 Dec 2026): the P1 total for every client and, once a
 * Catalog Health fix is measured, won back to date beside it, by Roadmap · Progress's own rule
 * (wonBack) cut to the lines the total adds. MAP at risk stays off the strip, pending his decision.
 */
export function CatalogStrip({ dollar, onOpen }: { dollar: StoryDollar | null; onOpen: (spokeId: string, subTab?: string) => void }) {
  const read = useDoneProgress();
  const sum = useMemo(() => {
    if (read.phase !== "ready") return null;
    const lines = new Set<string>(SPOKE_TOTAL_LINES.catalog_health_total);
    const entries = progressEntries(read.records, read.snapshots, () => null).filter((entry) => lines.has(entry.snapshot?.estimate_line ?? ""));
    return wonBack(entries);
  }, [read]);
  if (!dollar) return null;
  if (!sum || sum.priced === 0) return <DollarCard dollar={dollar} onOpen={onOpen} />;
  const won = (
    <FigureTip title="Won back to date" desc={wonBackTip(sum)}>
      <span data-story-figure-text>{monthText(sum)}</span>
    </FigureTip>
  );
  return <LedgerCard open={dollar} wonBack={won} onOpen={onOpen} openLabel={dollar.label || "Catalog Health total"} wonKey="retail-won-back" />;
}

/**
 * Summary's ledger (ST-09): won back to date beside still open, from the same read and rules as
 * Roadmap · Progress (lib/roadmap/progress-read.ts, lib/roadmap/progress.ts), so the two screens
 * always match. Still open leaves out the listing fixes whose to-do is Done or set aside.
 */
export function StoryLedger({ estimates, pending, onOpen }: { estimates: ClientEstimates | null; pending: StoryDollar | null; onOpen: (spokeId: string, subTab?: string) => void }) {
  const read = useDoneProgress();
  const ctl = useCheckSetAsides(SET_ASIDE_CHECKS.commandCenterQueue, "Action Items");
  const open = useMemo(() => {
    if (!estimates) return pending;
    return stillOpenDollar(estimates, closedLines(FIX_ROW_LINES, (itemId) => ctl.active.has(roadmapSetAsideKey({ id: itemId }))));
  }, [ctl.active, estimates, pending]);
  return <LedgerCard open={open} wonBack={<WonBackFigure read={read} />} onOpen={onOpen} />;
}
