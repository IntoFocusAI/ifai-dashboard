"use client";

import "@/components/v3/live/catalog-health.css";
import { useEffect, useMemo, useState } from "react";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import { SourceTag } from "@/components/v3/live/SourceTag";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { stockEpisodesTableId } from "@/lib/export/tables";
import { formatInt, formatUsd } from "@/lib/fender-canvas/format";
import {
  amazonHref,
  awaitingInputsReason,
  baselineInput,
  EPISODE_COLUMNS,
  EPISODE_STATE_LABELS,
  episodeEndLabel,
  episodeKey,
  expectedOosDays,
  formatDay,
  keepaHref,
  lostSales,
  NO_SALES_REPORTED_TIP,
  num,
  RATE_SOURCE_LABELS,
  salesRate,
  stockEpisodesQuery,
  type StockEpisode,
  type StockLossRow,
} from "@/lib/fender-canvas/stock-loss";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import { LoadingMark } from "@/components/v3/live/LoadingMark";

const NO_BUY_BOX_REFERENCE_TIP = "No Buy Box days are not part of this estimate.";

/** One dated stretch as the table reads it. No ASIN, so each row keeps its own key in a download. */
type EpisodeRow = Omit<StockEpisode, "asin">;

const COLUMNS: RetailColumn[] = EPISODE_COLUMNS.map((column) => ({
  ...column,
  label: column.name,
  minWidth: 88,
}));

function episodeSortValue(row: EpisodeRow, columnId: string): SortInput {
  if (columnId === "state") return EPISODE_STATE_LABELS[row.state];
  if (columnId === "started") return row.start_day;
  // A stretch still going has no end date: it sorts as missing, after every dated row.
  if (columnId === "ended") return row.ongoing ? null : row.end_day;
  if (columnId === "days") return row.days;
  return null;
}

/** Dated out-of-stock and no-Buy-Box stretches for one listing, on the shared table chrome (X-33). */
function EpisodeTable({ asin, episodes }: { asin: string; episodes: readonly StockEpisode[] }) {
  const rows = useMemo<EpisodeRow[]>(
    () => episodes.map(({ state, start_day, end_day, days, ongoing }) => ({ state, start_day, end_day, days, ongoing })),
    [episodes],
  );
  const sorted = useClientTableSort(rows, COLUMNS, episodeSortValue);
  return (
    <ResizableTable
      tableId={stockEpisodesTableId(asin)}
      columns={COLUMNS}
      freezeHeader
      maxHeight={320}
      sort={sorted.sort}
      onSort={sorted.onSort}
      tableClassName="table-no-row-hover"
    >
      <tbody>
        {sorted.rows.map((episode) => (
          <tr key={episodeKey(episode)} data-episode-state={episode.state}>
            <td>{EPISODE_STATE_LABELS[episode.state]}</td>
            <td>{formatDay(episode.start_day)}</td>
            <td>{episodeEndLabel(episode)}</td>
            <td>{formatInt(episode.days)}</td>
          </tr>
        ))}
      </tbody>
    </ResizableTable>
  );
}

function EpisodeList({ asin }: { asin: string }) {
  const [state, setState] = useState<"loading" | "unavailable" | StockEpisode[]>("loading");

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(stockEpisodesQuery(asin))
      .then(({ data, error }) => {
        if (cancelled) return;
        setState(error ? "unavailable" : ((data ?? []) as StockEpisode[]));
      })
      .catch(() => {
        if (!cancelled) setState("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [asin]);

  if (state === "loading") return <p className="retail-missing"><LoadingMark label="Loading the dated stretches" /></p>;
  if (state === "unavailable") {
    return <p className="retail-missing">The dated stretches could not be loaded.</p>;
  }
  if (state.length === 0) {
    return <p className="retail-missing">No out-of-stock or no-Buy-Box stretch in the last 12 months.</p>;
  }
  return <EpisodeTable asin={asin} episodes={state} />;
}

const fmtDays = (days: number | null) => (days == null ? "" : (Math.round(days * 10) / 10).toLocaleString("en-US"));

/** How the listing's sales per in-stock day were found: SmartScout's revenue over Keepa's in-stock days, or the yearly line's estimate. */
function RateLines({ row }: { row: StockLossRow }) {
  const rate = salesRate(row)!;
  const input = baselineInput(row);
  if (rate.reportedNoSales) {
    return (
      <li>
        Sales source: <strong>SmartScout</strong>. {NO_SALES_REPORTED_TIP}
      </li>
    );
  }
  if (rate.source === "smartscout" && row.revenue_source === "smartscout" && input.value != null && input.days) {
    return (
      <>
        <li>
          Sales source: <strong>{RATE_SOURCE_LABELS[rate.source]}</strong>
        </li>
        <li>
          {input.label}: <strong>{formatUsd(input.value)}</strong> <SourceTag source="SmartScout" />
        </li>
        <li>
          Days in stock in that window: <strong>{formatInt(input.days)}</strong> <SourceTag source="Keepa" />
        </li>
        <li>
          Sales per in-stock day: {formatUsd(input.value)} ÷ {formatInt(input.days)} = <strong>{formatUsd(rate.perInStockDay)}</strong>
        </li>
      </>
    );
  }
  return (
    <>
      <li>
        Sales source: <strong>{RATE_SOURCE_LABELS[rate.source]}</strong>, the same figure the yearly out-of-stock line uses
      </li>
      <li>
        Sales per in-stock day: <strong>{formatUsd(rate.perInStockDay)}</strong> <SourceTag source="Estimate" />
      </li>
    </>
  );
}

/** The row drawer on Out of Stock: the inputs and the math, then the dated stretches. */
export function StockLossDetail({ row }: { row: StockLossRow }) {
  const rate = salesRate(row);
  const perDay = rate?.perInStockDay ?? null;
  const oos365 = num(row.oos_days_365);
  const observed = num(row.observed_days_365);
  const ahead = ([30, 90] as const).map((window) => ({ window, days: expectedOosDays(row, window), lost: lostSales(row, window) }));
  const nobb = num(row.no_buy_box_days_365);
  const keepa = keepaHref(row.asin);
  const amazon = amazonHref(row.asin);

  return (
    <div className="stock-loss-drawer" data-stock-loss-drawer={row.asin}>
      <div className="stock-loss-inputs">
        <h4>How this estimate is built</h4>
        {rate ? (
          <ol>
            <RateLines row={row} />
            <li>
              Estimated lost sales, last 12 months: {formatUsd(perDay)} × {formatInt(oos365)} out-of-stock days{" "}
              <SourceTag source="Keepa" /> = <strong>{formatUsd(lostSales(row, 365))}</strong> <SourceTag source="Estimate" />
            </li>
            {ahead.map((w) => (
              <li key={w.window} data-stock-loss-ahead={w.window}>
                Expected missed sales, next {w.window} days:{" "}
                {row.offline_now === true
                  ? `out of stock today, so all ${w.window} days are priced: `
                  : `${w.window} days × ${formatInt(oos365)} out-of-stock days of ${formatInt(observed)} observed = ${fmtDays(w.days)} days; `}
                {formatUsd(perDay)} × {fmtDays(w.days)} = <strong>{formatUsd(w.lost)}</strong> <SourceTag source="Estimate" />
              </li>
            ))}
            <li>
              Out-of-stock days, last 30 days: {formatInt(num(row.oos_days_30) ?? 0)}; last 90 days:{" "}
              {formatInt(num(row.oos_days_90) ?? 0)} <SourceTag source="Keepa" />
            </li>
            {nobb ? (
              <li>
                No Buy Box days, last 12 months: {formatInt(nobb)} <SourceTag source="Keepa" />.{" "}
                <FigureTip title="No Buy Box days" desc={NO_BUY_BOX_REFERENCE_TIP} testId="no-buy-box-reference">
                  Listed for reference
                </FigureTip>
                .
              </li>
            ) : null}
          </ol>
        ) : (
          <p className="retail-missing">
            Awaiting inputs. {awaitingInputsReason(row)} The out-of-stock days below are still from Keepa.
          </p>
        )}
        <p className="stock-loss-sources">
          Keepa history through {formatDay(row.history_through) ?? "an unknown date"}
          {row.smartscout_snapshot_date
            ? `. SmartScout read ${formatDay(row.smartscout_snapshot_date)}.`
            : "."}{" "}
          {keepa ? (
            <a href={keepa} target="_blank" rel="noopener noreferrer">
              Open the Keepa chart
            </a>
          ) : null}
          {keepa && amazon ? " · " : null}
          {amazon ? (
            <a href={amazon} target="_blank" rel="noopener noreferrer">
              Open the Amazon listing
            </a>
          ) : null}
        </p>
      </div>
      <div className="stock-loss-episodes">
        <h4>
          Dated stretches, last 12 months <SourceTag source="Keepa" />
        </h4>
        <EpisodeList asin={row.asin} />
      </div>
    </div>
  );
}
