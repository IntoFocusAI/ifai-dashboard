"use client";

import { Fragment } from "react";
import { BuyBoxCauseCard } from "@/components/v3/live/BuyBoxCauseCard";
import {
  BUY_BOX_ESTIMATE_COLUMN,
  BuyBoxEstimateCard,
  BuyBoxListingCell,
  buyBoxListingMid,
  useBuyBoxPeriodLine,
} from "@/components/v3/live/estimates/BuyBoxEstimate";
import { ExplainerCallout } from "@/components/v3/live/ExplainerCallout";
import { DefinedTerm } from "@/components/v3/live/DefinedTerm";
import { useWithheldListings } from "@/components/v3/live/useWithheldListings";
import {
  RETAIL_FIT_TABLE,
  RetailShareDisc,
  RetailStatusMark,
  wrapColumnIdsAfterFirst,
} from "@/components/v3/live/RetailOverviewFigure";
import { PriceMatchesSection } from "@/components/v3/live/PriceMatchesSection";
import { ResizableTable } from "@/components/v3/live/ResizableTable";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import {
  SET_ASIDE_COLUMN_ID,
  SET_ASIDE_SORT_COLUMN,
  SetAsideCell,
  SetAsideFormRow,
  SetAsideHistory,
  setAsideSortValue,
  useCheckSetAsides,
} from "@/components/v3/live/SetAsideTable";
import { listingRowEstimate } from "@/lib/set-aside/done-estimate";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";
import {
  SUPPRESSED_LISTINGS_TABLE_COLUMNS,
  FeaturedOfferTableRow,
} from "@/components/v3/live/FeaturedOfferRow";
import { BenchmarkCoverageText } from "@/components/v3/live/FeaturedOfferReadings";
import { lowerPricesElsewhere, type WithheldCauseRow } from "@/lib/fender-canvas/buy-box-cause";
import {
  aboveBenchmarkDollars,
  benchmarkDollars,
  listingLabel,
  observedOfferDollars,
} from "@/lib/fender-canvas/featured-offer";
import { PartialFigureMark } from "@/components/v3/live/FigureTip";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import {
  confirmedSuppressionSentence,
  featuredOfferFreshnessSentence,
  featuredOfferJob,
} from "@/lib/fender-canvas/featured-offer-copy";
import type { RetailCanvasRead } from "@/lib/fender-canvas/portfolio-retail-display";
import { buyBoxHero, heroFigureColor, heroFigureTone } from "@/lib/fender-canvas/retail-overview-lead";
import type { CanvasFreshnessRow } from "@/lib/fender-canvas/types";
import { HeroBand } from "@/components/v3/live/HeroBand";
import { LoadingMark } from "@/components/v3/live/LoadingMark";
import { PendingRing } from "@/components/v3/live/PendingFigure";


// The outside-price column wraps a little sooner here, so the estimate column fits at 1280 wide.
const TABLE_COLUMNS = [
  ...SUPPRESSED_LISTINGS_TABLE_COLUMNS.map((column) => (column.id === "lower" ? { ...column, width: 128, minWidth: 104 } : column)),
  BUY_BOX_ESTIMATE_COLUMN,
  SET_ASIDE_SORT_COLUMN,
];

/** Keep the share card tight around the figure; do not stretch to the panel edge. */
const HERO_CARD_STYLE = {
  flex: "0 0 auto",
  width: "fit-content",
  maxWidth: "100%",
  alignSelf: "flex-start" as const,
};

/** One ceo-callout in the hero band's notes column (X-36), not a nested content-box. */
const NOTES_BOX_STYLE = {
  margin: 0,
};

const TABLE_BLOCK_STYLE = {
  marginTop: 12,
};

/**
 * Brian Magazu, 9 Dec 2026 (Draft B): the explainer says the rule in one sentence; this detail moves
 * into its Buy Box tooltip.
 */
const BUY_BOX_DETAIL =
  "Amazon does not name the store with that lowest price, and a listing can be withheld for other reasons too. A price cause is confirmed only where Amazon published that price.";

const OBSERVED_OFFER_NOTE =
  "The observed offer and Amazon's reference price come from the same Amazon listing read, so the gap compares one moment. A blank gap means this reading has no comparable pair yet.";

function suppressedSortValue(row: WithheldCauseRow, columnId: string): SortInput {
  if (columnId === "listing") return listingLabel(row).trim() || null;
  if (columnId === "offer") return observedOfferDollars(row);
  if (columnId === "benchmark") return benchmarkDollars(row);
  if (columnId === "gap") return aboveBenchmarkDollars(row);
  if (columnId === "lower") return lowerPricesElsewhere(row)[0]?.price ?? null;
  return row.featured_offer_checked_at ?? null;
}

/** Reading passages for the notes callout body (one paragraph, space-separated). */
function ReadingNotes({
  read,
  freshness,
}: {
  read: RetailCanvasRead;
  freshness?: CanvasFreshnessRow[] | null;
}) {
  if (read.phase === "loading") return <><LoadingMark label="Loading the Buy Box reading" /></>;
  if (read.phase === "error") return <>The retail read could not be loaded.</>;
  const counts = read.snapshot.suppressedListings.detail?.counts;
  if (!counts) {
    return (
      <>{read.snapshot.suppressedListings.missingMessage ?? "The Buy Box reading has not been stored."}</>
    );
  }
  return (
    <>
      {confirmedSuppressionSentence(counts)} <BenchmarkCoverageText counts={counts} />{" "}
      {featuredOfferFreshnessSentence(counts, featuredOfferJob(freshness))}
    </>
  );
}

/**
 * Same Buy Box Withheld share as Retail Overview: percentage, N of M, and disc.
 * Static in-tab lead (not a navigation control). Card width follows the figure.
 */
function SuppressedListingsLead({ read }: { read: RetailCanvasRead }) {
  if (read.phase === "loading") {
    return (
      <div
        className="content-box"
        data-suppressed-listings-lead=""
        style={HERO_CARD_STYLE}
      >
        <span className="ai-lead-figure"><PendingRing label="Loading the Buy Box reading" /></span>
      </div>
    );
  }
  if (read.phase === "error") {
    return (
      <div
        className="content-box"
        data-suppressed-listings-lead=""
        style={HERO_CARD_STYLE}
      >
        <span className="ai-lead-figure">The retail read could not be loaded.</span>
      </div>
    );
  }

  const hero = buyBoxHero(read.snapshot);

  return (
    <div
      className="content-box findability-lead-card"
      data-suppressed-listings-lead=""
      style={HERO_CARD_STYLE}
    >
      <div>
        <span data-suppressed-listings-lead-label="">{hero.label}</span>
      </div>
      <div className="findability-lead-row" data-suppressed-listings-lead-row="">
        <div className="findability-lead-figures">
          <span
            className="ai-lead-figure"
            style={{ color: heroFigureColor(hero) }}
            data-suppressed-listings-lead-percent=""
            data-suppressed-listings-lead-tone={hero.tone}
            data-suppressed-listings-lead-numerator={hero.numerator ?? ""}
            data-suppressed-listings-lead-denominator={hero.denominator ?? ""}
          >
            <PartialFigureMark partial={hero.partial} testId="suppressed-lead-stale">
              {hero.percent}
            </PartialFigureMark>
          </span>
          {hero.ratio ? (
            <span
              className="findability-lead-ratio"
              data-suppressed-listings-lead-ratio=""
            >
              {hero.ratio}
            </span>
          ) : null}
          <RetailStatusMark tone={heroFigureTone(hero)} />
        </div>
        {hero.pie ? <RetailShareDisc pie={hero.pie} measuredKey="contradicted" tip={hero.tip} /> : null}
      </div>
      <span className="metric-card-sub" data-suppressed-listings-lead-explainer="">
        {hero.explainer}
      </span>
    </div>
  );
}

/**
 * One Hide-able callout beside the share: why explanation plus reading sentences
 * in a single paragraph inside `.ceo-callout-body`.
 */
function SuppressedListingsNotes({
  read,
  freshness,
}: {
  read: RetailCanvasRead;
  freshness?: CanvasFreshnessRow[] | null;
}) {
  return (
    <ExplainerCallout
      question="Why can a listing lose the Buy Box?"
      attrs={{ "data-suppressed-listings-notes": "" }}
      style={NOTES_BOX_STYLE}
    >
      Amazon withholds the <DefinedTerm term="Buy Box" more={BUY_BOX_DETAIL} /> when the offer costs more than the
      lowest price it found elsewhere. <ReadingNotes read={read} freshness={freshness} />{" "}
      {OBSERVED_OFFER_NOTE}
    </ExplainerCallout>
  );
}

export function SuppressedListingsPanel({
  read,
  freshness = null,
}: {
  read: RetailCanvasRead;
  freshness?: CanvasFreshnessRow[] | null;
}) {
  const state = useWithheldListings();
  const rows = typeof state === "object" ? state.rows : null;
  // R-06 and R-07: the one Buy Box dollar, over the date pill's days.
  const period = useBuyBoxPeriodLine();
  // Done saves the listing's figure as its cell shows it (Worker 37.8).
  const setAsides = useCheckSetAsides(SET_ASIDE_CHECKS.buyboxSuppression, "Suppressed Listings", (asin) =>
    listingRowEstimate(period.line, period.byAsin.get(asin)),
  );
  const sorted = useClientTableSort(rows ?? [], TABLE_COLUMNS, (row, columnId) => {
    const asin = typeof row.asin === "string" ? row.asin : "";
    if (columnId === SET_ASIDE_COLUMN_ID) return setAsideSortValue(setAsides, asin);
    if (columnId === BUY_BOX_ESTIMATE_COLUMN.id) return buyBoxListingMid(period, asin);
    return suppressedSortValue(row, columnId);
  });

  return (
    <div className="suppressed-listings retail-surface">
      <HeroBand
        equalHeights
        bandAttrs={{ "data-suppressed-listings-top": "" }}
        heroes={
          <>
            <SuppressedListingsLead read={read} />
            <BuyBoxEstimateCard period={period} />
            {rows ? <BuyBoxCauseCard rows={rows} /> : null}
          </>
        }
        notes={<SuppressedListingsNotes read={read} freshness={freshness} />}
      />
      <div data-suppressed-listings-table="" style={TABLE_BLOCK_STYLE}>
        {state === "loading" ? (
          <p className="retail-missing"><LoadingMark label="Loading withheld listings" /></p>
        ) : null}
        {state === "unavailable" ? (
          <p className="retail-missing">The withheld listings could not be loaded.</p>
        ) : null}
        {rows ? (
          <ResizableTable
            tableId="suppressed-listings"
            columns={TABLE_COLUMNS}
            freezeHeader
            maxHeight={520}
            sort={sorted.sort}
            onSort={sorted.onSort}
            wrapColumnIds={wrapColumnIdsAfterFirst(TABLE_COLUMNS)}
            tableClassName={RETAIL_FIT_TABLE}
          >
            <tbody>
              {sorted.rows.length === 0 ? (
                <tr>
                  <td colSpan={TABLE_COLUMNS.length}>
                    No monitored listing has a withheld Buy Box in the current reading.
                  </td>
                </tr>
              ) : (
                sorted.rows.map((row) => {
                  const asin = typeof row.asin === "string" ? row.asin : "";
                  const valid = /^[A-Z0-9]{10}$/.test(asin);
                  return (
                    <Fragment key={asin}>
                      <FeaturedOfferTableRow
                        row={row}
                        trailing={
                          <>
                            <BuyBoxListingCell period={period} asin={asin} />
                            <SetAsideCell ctl={setAsides} entityKey={asin} canSetAside={valid} />
                          </>
                        }
                      />
                      <SetAsideFormRow
                        ctl={setAsides}
                        entityKey={asin}
                        entityLabel={listingLabel(row) || null}
                        colSpan={TABLE_COLUMNS.length}
                      />
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </ResizableTable>
        ) : null}
        <SetAsideHistory ctl={setAsides} />
      </div>
      {rows ? <PriceMatchesSection rows={rows} /> : null}
    </div>
  );
}
