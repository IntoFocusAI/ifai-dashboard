import { loadRetailListings } from "@/lib/canvasData";
import { loadDashboardAsOf } from "@/lib/export/as-of";
import type { SourceRead } from "@/lib/export/types";
import { formatUsd, pendingLabel } from "@/lib/fender-canvas/format";
import {
  listingChannelFacts,
  listingLabel,
  missingCheckedPageLabel,
  shownChannelGap,
  type MapSourceRow,
  mapTabModel,
} from "@/lib/fender-canvas/map-channels";
import {
  approvedExceptionAsins,
  withMapApprovedExceptions,
  withoutApprovedExceptions,
  type MapSetAsideFields,
} from "@/lib/fender-canvas/map-approved-exceptions";
import {
  ANALYST_ESTIMATE_LABEL,
  AWAITING_INPUTS_LABEL,
  MAP_EXPOSURE_LABEL,
  MAP_EXPOSURE_ORDER,
  MAP_KEEPA_ESTIMATE_LABEL,
  MAP_KEEPA_SOURCE,
  MAP_UNITS_LABEL,
  MAP_UNITS_SOURCE,
  formatKeepaValue,
  formatMapUnits,
  keepaRuleSentence,
  mapExposureTip,
  mapNoSalesCount,
  awaitingReasonSentence,
  loadMapUnits,
  mapAwaitingSentence,
  mapExposure,
  mapExposureCoverage,
  mapExposureOrder,
  mapExposureSummary,
  mapUnitsLookup,
  type MapExposure,
} from "@/lib/fender-canvas/map-exposure";
import { mapPricesNotStored } from "@/lib/fender-canvas/portfolio-retail";
import { loadPortfolioRetailSnapshot } from "@/lib/fender-canvas/portfolio-retail-queries";
import { mapHero, mapLeakageTip } from "@/lib/fender-canvas/retail-overview-lead";
import { activeSetAsideClientKey, SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";

const FAILED = "Below-MAP rows are not available.";

/** The tab's rows: listings with their retailer rows attached (R-10), worst leakage first. */
async function loadRows(violationsOnly: boolean): Promise<{ rows: MapSourceRow[]; retailerKeys: string[] }> {
  const read = await loadRetailListings(violationsOnly ? { violationsOnly: true } : undefined);
  return { rows: read.rows, retailerKeys: read.retailers.map((retailer) => retailer.key) };
}

/** The approved MAP exceptions, read as the screen's set-aside store reads them. */
export async function loadExceptions(): Promise<{ asins: Set<string>; failed: boolean }> {
  try {
    const { data, error } = await getPublicCanvasSupabase()
      .from("canvas_issue_set_asides")
      .select("entity_key,status,outcome,reason_code")
      .eq("client_key", activeSetAsideClientKey())
      .eq("check_key", SET_ASIDE_CHECKS.mapPricing);
    if (error) return { asins: new Set(), failed: true };
    return { asins: approvedExceptionAsins((data ?? []) as MapSetAsideFields[]), failed: false };
  } catch {
    return { asins: new Set(), failed: true };
  }
}

function cellText(price: number | null, gap: number | null, note: string | null): string {
  if (price == null && gap == null) return "";
  const shown = shownChannelGap(gap);
  return [price != null ? formatUsd(price) : null, shown != null ? formatUsd(shown, { signed: true }) : null, note]
    .filter(Boolean)
    .join(" ");
}

/** The exposure cell as the screen reads it: the dollars, No sales seen, or Awaiting inputs with its reason. */
function exposureText(exposure: MapExposure): string {
  if (exposure.status === "estimated" && exposure.source === "keepa") {
    return `${formatUsd(exposure.value)} (${MAP_KEEPA_ESTIMATE_LABEL}, range ${formatUsd(exposure.valueLow)} to ${formatUsd(exposure.valueHigh)})`;
  }
  if (exposure.status === "estimated") return formatUsd(exposure.value);
  if (exposure.status === "no_sales") return mapExposureTip(exposure);
  return `${AWAITING_INPUTS_LABEL}. ${awaitingReasonSentence(exposure.reason)}`;
}

/** Which source the units came from, for the CSV's units-source column. */
function unitsSourceText(exposure: MapExposure): string {
  if (exposure.status === "estimated" && exposure.source === "keepa") {
    return `${MAP_KEEPA_SOURCE}: ${exposure.drops} sales-rank ${exposure.drops === 1 ? "drop" : "drops"} in 30 days`;
  }
  if (exposure.status === "estimated") return MAP_UNITS_SOURCE;
  return "";
}

/** MAP listings in the same order and columns the tab shows before a column header is clicked. */
export async function loadMapSource(): Promise<SourceRead> {
  try {
    const snapshot = await loadPortfolioRetailSnapshot();
    const pricesNotStored = snapshot.mapLeakage.missingMessage === mapPricesNotStored();
    const [{ rows: readRows, retailerKeys }, exceptions, asOf] = await Promise.all([
      loadRows(!pricesNotStored),
      loadExceptions(),
      loadDashboardAsOf(),
    ]);
    // R-09: the same unit read the tab makes. A failed read adds no exposure column.
    const unitRows = pricesNotStored ? null : await loadMapUnits(readRows.map((row) => row.asin));
    const units = unitRows ? mapUnitsLookup(unitRows) : null;
    const rows = units ? mapExposureOrder(readRows, units) : readRows;
    const counted = withMapApprovedExceptions(snapshot, exceptions.asins, { failed: exceptions.failed });
    const hero = mapHero(counted);
    const model = mapTabModel(rows, retailerKeys);
    const retailerColumns = model.columns.filter((column) => column.key !== "amazon");
    const header = ["Listing", "ASIN", "MAP"];
    if (model.showAmazon) header.push("Amazon");
    if (units) {
      header.push(
        `${MAP_UNITS_LABEL} (${MAP_UNITS_SOURCE} or ${MAP_KEEPA_SOURCE})`,
        "Units source",
        `${MAP_EXPOSURE_LABEL} a month (${ANALYST_ESTIMATE_LABEL})`,
      );
    }
    for (const column of retailerColumns) header.push(column.name);

    const body = rows.map((row) => {
      const facts = new Map(listingChannelFacts(row).map((fact) => [fact.key, fact]));
      const line = [
        listingLabel(row),
        row.asin,
        row.map_price != null ? formatUsd(row.map_price) : pendingLabel(),
      ];
      const push = (key: string, href: string | null, requirePage: boolean) => {
        const fact = facts.get(key);
        const note = missingCheckedPageLabel(requirePage, href, fact?.price);
        line.push(cellText(fact?.price ?? null, fact?.gap ?? null, note));
      };
      if (model.showAmazon) push("amazon", null, false);
      if (units) {
        const exposure = mapExposure(row, units);
        const shownUnits =
          exposure.units == null ? "" : exposure.status === "estimated" && exposure.source === "keepa" ? formatMapUnits(exposure.units) : String(exposure.units);
        line.push(shownUnits, unitsSourceText(exposure), exposureText(exposure));
      }
      for (const column of retailerColumns) push(column.key, facts.get(column.key)?.url ?? null, true);
      return { key: row.asin, cells: line };
    });

    const violations =
      mapLeakageTip(counted) ??
      (hero.ratio ? `${hero.label}: ${hero.ratio}.` : hero.explainer);
    const summary = units ? mapExposureSummary(withoutApprovedExceptions(rows, exceptions.asins), units) : null;
    const exposureSentence = summary
      ? [
          summary.totalValue != null
            ? `${MAP_EXPOSURE_LABEL} (${ANALYST_ESTIMATE_LABEL}, ${MAP_UNITS_SOURCE} units): ${formatUsd(summary.totalValue)} a month.`
            : null,
          summary.keepaValue
            ? `${MAP_EXPOSURE_LABEL} (${ANALYST_ESTIMATE_LABEL}, ${MAP_KEEPA_ESTIMATE_LABEL}): ${formatKeepaValue(summary.keepaValue)}.`
            : null,
          mapExposureCoverage(summary),
          summary.keepaEstimated > 0 || summary.noSales > 0 ? keepaRuleSentence() : null,
          mapNoSalesCount(summary),
          mapAwaitingSentence(summary),
        ]
          .filter(Boolean)
          .join(" ")
      : null;
    const population = [violations, exposureSentence].filter(Boolean).join(" ");
    return {
      ok: true,
      source: {
        table: "map-listings",
        header,
        rows: body,
        filter: pricesNotStored ? null : "Priced below MAP.",
        sort: units ? `${MAP_EXPOSURE_ORDER}.` : "Worst leakage, lowest first.",
        population,
        asOf: asOf.asOf,
        setAsideCheck: SET_ASIDE_CHECKS.mapPricing,
      },
    };
  } catch {
    return { ok: false, message: FAILED };
  }
}
