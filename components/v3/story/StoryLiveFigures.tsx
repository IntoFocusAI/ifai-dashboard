"use client";

import { useMemo } from "react";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import { useCheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { usePriceMatches } from "@/components/v3/live/usePriceMatches";
import { useWithheldListings } from "@/components/v3/live/useWithheldListings";
import { useWonBack } from "@/components/v3/story/useWonBack";
import { formatInt, formatMoneyShort, formatMoneySpan } from "@/lib/fender-canvas/format";
import { priceMatchCounts, priceMatchesByListing, priceMatchScope, withoutIgnored } from "@/lib/fender-canvas/price-match";
import { withOfferSellers, withheldOfferSellers } from "@/lib/fender-canvas/withheld-offer-seller";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";
import { LedgerCard } from "@/lib/canvas-sdk/story/StoryParts";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { roadmapSetAsideKey } from "@/lib/export/roadmap-csv";
import { stillOpenDollar } from "@/lib/story/dollars";
import type { StoryDollar } from "@/lib/story/types";
import { closedLines } from "@/lib/story/won-back";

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

/** Summary's won back to date: the Done items' saved analyst estimates, a month. $0 before any. */
function WonBackFigure() {
  const read = useWonBack();
  if (read === "loading") return <PendingRing />;
  if ("error" in read) {
    return (
      <FigureTip title="Won back to date" desc={`The Done records did not load: ${read.error}`}>
        Not available*
      </FigureTip>
    );
  }
  const tip =
    read.priced > 0
      ? `${formatInt(read.priced)} of ${formatInt(read.done)} Done items add to this figure: the Phase 1 lines, each line once. Range: ${formatMoneySpan(read.low, read.high)} a month.`
      : "Grows when a listing fix that carries an analyst estimate is marked Done in Action Items.";
  return (
    <FigureTip title="Won back to date" desc={tip}>
      <span data-story-figure-text>{formatMoneyShort(read.mid)}</span>
    </FigureTip>
  );
}

/**
 * Summary's ledger (ST-09): won back to date beside still open, on Roadmap · Progress's rules
 * (PR 423). Still open leaves out the listing fixes whose to-do is Done or set aside.
 */
export function StoryLedger({ estimates, pending, onOpen }: { estimates: ClientEstimates | null; pending: StoryDollar | null; onOpen: (spokeId: string, subTab?: string) => void }) {
  const ctl = useCheckSetAsides(SET_ASIDE_CHECKS.commandCenterQueue, "Action Items");
  const open = useMemo(() => {
    if (!estimates) return pending;
    return stillOpenDollar(estimates, closedLines((itemId) => ctl.active.has(roadmapSetAsideKey({ id: itemId }))));
  }, [ctl.active, estimates, pending]);
  return <LedgerCard open={open} wonBack={<WonBackFigure />} onOpen={onOpen} />;
}
