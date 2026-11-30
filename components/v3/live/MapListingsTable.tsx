"use client";

import { Fragment } from "react";
import "@/components/v3/live/catalog-health.css";
import { ChannelPriceCell } from "@/components/v3/live/ChannelPriceCell";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { ListingName, RETAIL_FIT_TABLE, wrapColumnIdsAfterFirst } from "@/components/v3/live/RetailOverviewFigure";
import { ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import {
  SET_ASIDE_SORT_COLUMN,
  SET_ASIDE_COLUMN_ID,
  SetAsideCell,
  SetAsideFormRow,
  SetAsideHistory,
  setAsideSortValue,
  useCheckSetAsides,
} from "@/components/v3/live/SetAsideTable";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";
import { formatInt, formatUsd, pendingLabel } from "@/lib/fender-canvas/format";
import { mapListingSortValue } from "@/lib/fender-canvas/listing-table-sort";
import {
  listingChannelFacts,
  listingLabel,
  type MapSourceRow,
  type MapTabModel,
} from "@/lib/fender-canvas/map-channels";
import {
  ANALYST_ESTIMATE_LABEL,
  AWAITING_INPUTS_LABEL,
  MAP_EXPOSURE_LABEL,
  MAP_UNITS_LABEL,
  MAP_UNITS_SOURCE,
  mapExposure,
  mapExposureTip,
  type MapExposure,
  type MapUnitsLookup,
} from "@/lib/fender-canvas/map-exposure";
import {
  MAP_DURATION_LABEL,
  durationSortValue,
  durationText,
  durationTip,
  listingDuration,
  type MapDurationLookup,
} from "@/lib/fender-canvas/map-duration";
import { MAP_LISTING_COLUMN_WIDTH } from "@/lib/fender-canvas/retail-column-layout";
import { RETAIL_FINDING_LABELS } from "@/lib/fender-canvas/portfolio-retail";

export const MAP_UNITS_COLUMN_ID = "units";
export const MAP_EXPOSURE_COLUMN_ID = "exposure";
export const MAP_DURATION_COLUMN_ID = "duration";

/** Display name for a duration channel: Amazon, or the retailer's name from the table's columns. */
function channelNamer(model: MapTabModel): (channel: string) => string {
  const names = new Map(model.columns.map((column) => [column.key, column.name]));
  return (channel) => names.get(channel) ?? (channel === "amazon" ? "Amazon" : channel);
}

/** A column name with its source or estimate tag, as on the Out of Stock table. */
function tagged(name: string, tag: string, estimate = false) {
  return (
    <span className="sourced-label">
      {name}
      <span className={`source-tag ${estimate ? "source-tag-estimate" : "source-tag-smartscout"}`} data-source={tag}>
        {tag}
      </span>
    </span>
  );
}

function amazonHref(asin: string): string | null {
  return /^[A-Z0-9]{10}$/.test(asin) ? `https://www.amazon.com/dp/${asin}` : null;
}

function mapColumns(model: MapTabModel, withExposure: boolean, withDuration: boolean): RetailColumn[] {
  // Widths fit all nine columns in the panel at 1280 wide. A price stacks over its gap.
  const money = (id: string, name: string, width = 108): RetailColumn => ({
    id,
    name,
    label: name,
    width,
    minWidth: 96,
    className: "money",
    sort: "number",
  });
  const columns: RetailColumn[] = [
    {
      id: "listing",
      name: "Listing",
      label: "Listing",
      width: MAP_LISTING_COLUMN_WIDTH,
      minWidth: 140,
      className: "listing-col",
      sort: "text",
    },
    { id: "asin", name: "ASIN", label: "ASIN", width: 92, minWidth: 88, className: "asin-col", sort: "text" },
    { id: "map", name: "MAP", label: "MAP", width: 80, minWidth: 72, className: "money", sort: "number" },
  ];
  if (model.showAmazon) columns.push(money("amazon", "Amazon", 116));
  // R-09: Amazon gap x SmartScout units = discounted retail value, read left to right.
  if (withExposure) {
    columns.push({
      id: MAP_UNITS_COLUMN_ID,
      name: `${MAP_UNITS_LABEL} (${MAP_UNITS_SOURCE})`,
      label: tagged(MAP_UNITS_LABEL, MAP_UNITS_SOURCE),
      width: 96,
      minWidth: 84,
      className: "money",
      sort: "number",
    });
    columns.push({
      id: MAP_EXPOSURE_COLUMN_ID,
      name: `${MAP_EXPOSURE_LABEL} a month (${ANALYST_ESTIMATE_LABEL})`,
      label: tagged(`${MAP_EXPOSURE_LABEL} a month`, ANALYST_ESTIMATE_LABEL, true),
      width: 108,
      minWidth: 100,
      className: "money",
      sort: "number",
    });
  }
  // R-10: one column per retailer with a stored price, in the client's retailer order.
  for (const column of model.columns) if (column.key !== "amazon") columns.push(money(column.key, column.name));
  // R-09: days below MAP in the last 30 ("15 of 30 days"); the current streak is in the tooltip.
  if (withDuration) {
    columns.push({
      id: MAP_DURATION_COLUMN_ID,
      name: MAP_DURATION_LABEL,
      label: MAP_DURATION_LABEL,
      width: 96,
      minWidth: 88,
      className: "money",
      sort: "number",
    });
  }
  columns.push({ ...SET_ASIDE_SORT_COLUMN, width: 92, minWidth: 84 });
  return columns;
}

function ExposureCells({ exposure }: { exposure: MapExposure }) {
  const tip = mapExposureTip(exposure);
  return (
    <>
      <td className="money" data-map-units={exposure.units ?? ""}>
        {exposure.units != null ? formatInt(exposure.units) : null}
      </td>
      <td className="money" data-map-exposure-cell={exposure.status}>
        {exposure.status === "estimated" ? (
          <span {...figureTipAttrs(MAP_EXPOSURE_LABEL, tip, "map-exposure-row")}>{formatUsd(exposure.value)}</span>
        ) : (
          <span {...figureTipAttrs(AWAITING_INPUTS_LABEL, tip, "map-exposure-row")} className="ifai-term fo-note">
            {AWAITING_INPUTS_LABEL}
          </span>
        )}
      </td>
    </>
  );
}

function DurationCell({ duration }: { duration: ReturnType<typeof listingDuration> }) {
  return (
    <td className="money" data-map-duration={duration ? Math.round(duration.belowDays30) : ""}>
      {duration ? (
        <span {...figureTipAttrs(MAP_DURATION_LABEL, durationTip(duration), "map-duration-row")}>
          {durationText(duration)}
        </span>
      ) : null}
    </td>
  );
}

export function MapListingsTable({
  rows,
  model,
  pricesNotStored,
  units,
  durations,
}: {
  rows: MapSourceRow[];
  model: MapTabModel;
  pricesNotStored: boolean;
  /** SmartScout unit estimates by ASIN. Undefined while loading, null when the read failed. */
  units?: MapUnitsLookup | null;
  /** Current runs below MAP by ASIN (R-09), with the time they were read. Null leaves the column out. */
  durations?: { lookup: MapDurationLookup; now: number } | null;
}) {
  // The two exposure columns appear once the unit read answers. A failed read adds no column.
  const lookup = !pricesNotStored && units ? units : null;
  const runs = !pricesNotStored && durations ? durations : null;
  const nameChannel = channelNamer(model);
  const durationOf = (asin: string) =>
    runs ? listingDuration(asin, runs.lookup, nameChannel, runs.now) : null;
  const columns = mapColumns(model, lookup != null, runs != null);
  // R-12: approved MAP promotions are recorded here as "Approved exception".
  const setAsides = useCheckSetAsides(SET_ASIDE_CHECKS.mapPricing, RETAIL_FINDING_LABELS.map_leakage);
  const sorted = useClientTableSort(rows, columns, (row, columnId) => {
    if (columnId === SET_ASIDE_COLUMN_ID) return setAsideSortValue(setAsides, row.asin);
    if (columnId === MAP_DURATION_COLUMN_ID) return durationSortValue(durationOf(row.asin));
    if (lookup && (columnId === MAP_UNITS_COLUMN_ID || columnId === MAP_EXPOSURE_COLUMN_ID)) {
      const exposure = mapExposure(row, lookup);
      if (columnId === MAP_UNITS_COLUMN_ID) return exposure.units;
      return exposure.status === "estimated" ? exposure.value : null;
    }
    return mapListingSortValue(row, columnId, (id) => {
      const facts = listingChannelFacts(row);
      return facts.find((fact) => fact.key === id)?.price;
    });
  });

  return (
    <>
    <ResizableTable
      tableId="map-listings"
      columns={columns}
      freezeHeader
      maxHeight={520}
      sort={sorted.sort}
      onSort={sorted.onSort}
      wrapColumnIds={wrapColumnIdsAfterFirst(columns)}
      tableClassName={`table-no-row-hover ${RETAIL_FIT_TABLE}`}
    >
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length}>
              {pricesNotStored
                ? "No stored channel prices were returned."
                : "No active offers are under MAP."}
            </td>
          </tr>
        ) : (
          sorted.rows.map((row) => {
            const href = amazonHref(row.asin);
            const facts = new Map(
              listingChannelFacts(row).map((fact) => [fact.key, fact]),
            );
            return (
              <Fragment key={row.asin}>
              <tr>
                <td className="listing-col">
                  <ListingName name={listingLabel(row)} />
                </td>
                <td className="asin-col">
                  {href ? (
                    <a className="listing-link" href={href} target="_blank" rel="noopener noreferrer">
                      <span className="asin-chip">{row.asin}</span>
                    </a>
                  ) : (
                    <span className="asin-chip">{row.asin}</span>
                  )}
                </td>
                <td className="money">{row.map_price != null ? formatUsd(row.map_price) : pendingLabel()}</td>
                {model.showAmazon ? <ChannelPriceCell fact={facts.get("amazon")} /> : null}
                {lookup ? <ExposureCells exposure={mapExposure(row, lookup)} /> : null}
                {model.columns
                  .filter((column) => column.key !== "amazon")
                  .map((column) => {
                    const fact = facts.get(column.key);
                    return (
                      <ChannelPriceCell
                        key={column.key}
                        fact={fact}
                        href={fact?.url ?? null}
                        requireCheckedPage
                      />
                    );
                  })}
                {runs ? <DurationCell duration={durationOf(row.asin)} /> : null}
                <SetAsideCell ctl={setAsides} entityKey={row.asin} canSetAside={Boolean(href)} />
              </tr>
              <SetAsideFormRow
                ctl={setAsides}
                entityKey={row.asin}
                entityLabel={listingLabel(row)}
                colSpan={columns.length}
              />
              </Fragment>
            );
          })
        )}
      </tbody>
    </ResizableTable>
    <SetAsideHistory ctl={setAsides} />
    </>
  );
}
