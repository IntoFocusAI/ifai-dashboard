"use client";

import { Fragment, useEffect, useState } from "react";
import { DefinedTerm } from "@/components/v3/live/DefinedTerm";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import { ListingName, RETAIL_FIT_TABLE, wrapColumnIdsAfterFirst } from "@/components/v3/live/RetailOverviewFigure";
import { NewTag, SourceTag, type DataSource } from "@/components/v3/live/SourceTag";
import { StockLossDetail } from "@/components/v3/live/StockLossDetail";
import { EstimateLineCard } from "@/components/v3/live/estimates/EstimateLineFigure";
import { readClientEstimates } from "@/components/v3/live/estimates/useClientEstimates";
import { STOCK_LOSS_ESTIMATE_LINE } from "@/lib/fender-canvas/stock-loss";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { formatInt, formatUsd } from "@/lib/fender-canvas/format";
import {
  awaitingInputsReason,
  defaultStockLossOrder,
  loadStockLossRows,
  lostSales,
  noActiveOffer,
  NO_SALES_REPORTED_TIP,
  num,
  salesRate,
  stockOutSellerTip,
  withEstimateRates,
  type StockLossRow,
} from "@/lib/fender-canvas/stock-loss";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import { LoadingMark } from "@/components/v3/live/LoadingMark";
import { AsinLink } from "@/components/v3/live/AsinLink";

const NO_ACTIVE_OFFER_TIP = "The retail read found no active offer on this listing.";

function sourced(name: string, ...sources: DataSource[]) {
  return (
    <span className="sourced-label">
      {name}
      {sources.map((source) => (
        <SourceTag key={source} source={source} />
      ))}
    </span>
  );
}

const STOCK_LOSS_COLUMNS: RetailColumn[] = [
  { id: "listing", name: "Listing", label: "Listing", width: 260, minWidth: 220, sort: "text" },
  {
    id: "lost",
    name: "Est. lost sales, 12 months",
    label: sourced("Est. lost sales, 12 months", "Estimate"),
    width: 138,
    minWidth: 124,
    className: "money",
    sort: "number",
  },
  {
    id: "lost90",
    name: "Expected missed sales, next 90 days",
    label: sourced("Expected missed sales, next 90 days", "Estimate"),
    width: 138,
    minWidth: 124,
    className: "money",
    sort: "number",
  },
  {
    id: "lost30",
    name: "Expected missed sales, next 30 days",
    label: sourced("Expected missed sales, next 30 days", "Estimate"),
    width: 138,
    minWidth: 124,
    className: "money",
    sort: "number",
  },
  {
    id: "oos365",
    name: "Out-of-stock days, 12 months",
    label: sourced("Out-of-stock days, 12 months", "Keepa"),
    width: 112,
    minWidth: 104,
    sort: "number",
  },
  {
    id: "rate",
    name: "Sales per in-stock day",
    label: sourced("Sales per in-stock day", "SmartScout", "Keepa"),
    width: 104,
    minWidth: 96,
    className: "money",
    sort: "number",
  },
  {
    id: "nobb",
    name: "No Buy Box days, 12 months",
    label: sourced("No Buy Box days, 12 months", "Keepa"),
    width: 96,
    minWidth: 88,
    sort: "number",
  },
];

function sortValue(row: StockLossRow, columnId: string): SortInput {
  if (columnId === "listing") return (row.title ?? row.asin).trim() || null;
  if (columnId === "lost") return lostSales(row, 365);
  if (columnId === "lost90") return lostSales(row, 90);
  if (columnId === "lost30") return lostSales(row, 30);
  if (columnId === "oos365") return num(row.oos_days_365);
  if (columnId === "rate") return salesRate(row)?.perInStockDay ?? null;
  if (columnId === "nobb") return num(row.no_buy_box_days_365);
  return null;
}

function Explanation() {
  return (
    <div
      className="ceo-callout"
      data-stock-loss-cost-callout=""
      style={{ margin: 0, flex: "1 1 240px", minWidth: 200 }}
    >
      <div className="ceo-callout-header">
        <span>What does an out-of-stock day cost?</span>
      </div>
      <div className="ceo-callout-body">
        A listing is out of stock on a day when no seller has a new one for sale on Amazon, so
        shoppers cannot buy it there. The estimate takes the listing&apos;s sales per in-stock day,
        from <DefinedTerm term="SmartScout" /> and the days in stock according to{" "}
        <DefinedTerm term="Keepa" />, or from the same estimate the yearly line uses where SmartScout
        has no figure. The 12-month figure multiplies it by the days the listing was out of stock.
        The next 30 and 90 days price a listing out of stock today for the whole period, and a
        listing in stock today at its share of out-of-stock days over the last 12 months. It is an{" "}
        <span {...figureTipAttrs("analyst estimate", stockOutSellerTip(), "stock-loss-seller")}>analyst estimate</span>. A
        listing with no sales figure is awaiting inputs.
      </div>
    </div>
  );
}

export function StockLossPanel() {
  const [state, setState] = useState<
    "loading" | "unavailable" | { rows: StockLossRow[]; populationCount: number | null }
  >("loading");
  const [openAsin, setOpenAsin] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadStockLossRows()
      .then((next) => {
        if (cancelled) return;
        if (!next.available) {
          setState("unavailable");
          return;
        }
        setState({ rows: defaultStockLossOrder(next.rows), populationCount: next.populationCount });
        // The rows the yearly line prices, on its sales per in-stock day, once the shared read lands.
        readClientEstimates().then(
          (estimates) => {
            if (cancelled) return;
            setState({ rows: defaultStockLossOrder(withEstimateRates(next.rows, estimates)), populationCount: next.populationCount });
          },
          () => undefined,
        );
      })
      .catch(() => {
        if (!cancelled) setState("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = typeof state === "object" ? state.rows : null;
  const sorted = useClientTableSort(rows ?? [], STOCK_LOSS_COLUMNS, sortValue);

  return (
    <div className="stock-loss retail-surface">
      {state === "loading" ? <p className="retail-missing"><LoadingMark label="Loading the stock history" /></p> : null}
      {state === "unavailable" ? (
        <p className="retail-missing">The stock history could not be loaded.</p>
      ) : null}
      {rows && typeof state === "object" ? (
        <div
          className="stock-loss-lead"
          data-stock-loss-lead=""
          style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}
        >
          <EstimateLineCard lineId={STOCK_LOSS_ESTIMATE_LINE} />
          <Explanation />
        </div>
      ) : null}
      <div className="content-box" style={{ marginTop: 12 }}>
        <div className="content-box-title">
          <span className="stock-loss-title">
            Out of stock and lost sales
            <NewTag />
          </span>
          {rows ? <span className="tag-badge tag-neutral">{formatInt(rows.length)} listings</span> : null}
        </div>
        {rows && typeof state === "object" ? (
          <>
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", margin: "8px 0" }}>
              Select a listing to see the inputs behind its estimate and the dates it was out of stock.
            </p>
            <ResizableTable
              tableId="stock-loss"
              columns={STOCK_LOSS_COLUMNS}
              freezeHeader
              maxHeight={560}
              sort={sorted.sort}
              onSort={sorted.onSort}
              wrapColumnIds={wrapColumnIdsAfterFirst(STOCK_LOSS_COLUMNS)}
              tableClassName={RETAIL_FIT_TABLE}
            >
              <tbody>
                {sorted.rows.length === 0 ? (
                  <tr>
                    <td colSpan={STOCK_LOSS_COLUMNS.length}>
                      No listing was out of stock in the last 12 months.
                    </td>
                  </tr>
                ) : (
                  sorted.rows.map((row) => {
                    const open = openAsin === row.asin;
                    const rate = salesRate(row);
                    const awaiting = rate ? (
                      <span className="fo-note">Awaiting inputs</span>
                    ) : (
                      <span
                        {...figureTipAttrs("Awaiting inputs", awaitingInputsReason(row), "stock-loss-awaiting")}
                        className="ifai-term fo-note"
                      >
                        Awaiting inputs
                      </span>
                    );
                    const money = (value: number | null) =>
                      value == null ? (
                        awaiting
                      ) : rate?.reportedNoSales ? (
                        <span {...figureTipAttrs(formatUsd(value), NO_SALES_REPORTED_TIP, "stock-loss-no-sales")} className="ifai-term">
                          {formatUsd(value)}
                        </span>
                      ) : (
                        formatUsd(value)
                      );
                    const toggle = () => setOpenAsin(open ? null : row.asin);
                    return (
                      <Fragment key={row.asin}>
                        <tr
                          className="stock-loss-row"
                          data-asin={row.asin}
                          aria-expanded={open}
                          tabIndex={0}
                          onClick={toggle}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            toggle();
                          }}
                        >
                          <td>
                            <ListingName name={row.title ?? row.asin} />
                            <AsinLink asin={row.asin} />
                            {noActiveOffer(row) ? (
                              <span
                                {...figureTipAttrs("No active offer", NO_ACTIVE_OFFER_TIP, "no-active-offer")}
                                className="tag-badge tag-neutral stock-loss-offer-chip ifai-term"
                                data-no-active-offer=""
                              >
                                No active offer
                              </span>
                            ) : null}
                          </td>
                          <td className="money">{money(lostSales(row, 365))}</td>
                          <td className="money">{money(lostSales(row, 90))}</td>
                          <td className="money">{money(lostSales(row, 30))}</td>
                          <td>{formatInt(num(row.oos_days_365) ?? 0)}</td>
                          <td className="money">{rate ? money(rate.perInStockDay) : awaiting}</td>
                          <td>{formatInt(num(row.no_buy_box_days_365) ?? 0)}</td>
                        </tr>
                        {open ? (
                          <tr className="stock-loss-detail">
                            <td colSpan={STOCK_LOSS_COLUMNS.length}>
                              <StockLossDetail row={row} />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </ResizableTable>
          </>
        ) : null}
      </div>
    </div>
  );
}
