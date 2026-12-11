"use client";

import { useApiRunCatalog } from "@/components/v3/live/ai-search/useApiEngineLoad";
import { useFindability } from "@/components/v3/live/findability/FindabilityContext";
import { StatusGlyph } from "@/components/v3/live/StatusMark";
import { TOOLTIP_ROWS_ATTR } from "@/lib/canvas-sdk/tooltip-content";
import { dataAsOf, dataSourceFreshness, dataSourceLine, newestApiRunAt } from "@/lib/fender-canvas/data-source-freshness";
import type { CanvasFreshnessRow } from "@/lib/fender-canvas/types";
import { newestCheckedAttemptAt } from "@/lib/findability/last-checked";

/**
 * "Data as of <date>" in the map header. The tooltip lists each data source the client has with
 * its last check date; a source past twice its normal check interval reads "out of date" in the
 * Oxblood status color with its x mark, and the visible label carries the same x.
 */
export function DataFreshnessBar({
  fresh,
  stale,
}: {
  fresh: CanvasFreshnessRow[];
  stale?: boolean;
}) {
  // Brand-site pages fall back to the newest Findability row check when no job row exists.
  const findability = useFindability();
  const brandSiteChecked = findability.phase === "ready" ? newestCheckedAttemptAt(findability.rows) : null;
  // API engines: the newest run in the client's API run tables, beside the API run locks.
  const apiCatalog = useApiRunCatalog();
  const apiChecked = apiCatalog.phase === "ready" ? newestApiRunAt(apiCatalog.runs) : null;
  const sources = dataSourceFreshness(fresh, Date.now(), { brand_site: brandSiteChecked, ai_api: apiChecked });
  const asOfIso = dataAsOf(sources);
  const asOfLabel = asOfIso
    ? new Date(asOfIso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Not available*";
  // The API run list did not load: its last check is not known, so no older date stands in for it.
  const unknown = (id: string) => id === "ai_api" && apiCatalog.phase === "error";
  const lines = sources.map((source) => (unknown(source.id) ? `${source.label}: Not available*` : dataSourceLine(source)));
  const late = sources.map((source) => source.outOfDate && !unknown(source.id));
  const rows = lines.map((text, index) => (late[index] ? { text, bad: true } : { text }));
  const anyOutOfDate = late.some(Boolean);
  const desc = lines.length ? lines.join("\n") : "No data source has reported a check yet.";
  const rowsAttr = rows.length ? { [TOOLTIP_ROWS_ATTR]: JSON.stringify(rows) } : {};

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        fontSize: 11,
        color: "var(--text-muted)",
      }}
    >
      <span
        className="ifai-term data-freshness-label"
        data-ifai-tooltip-title="Last check by source"
        data-ifai-tooltip-desc={desc}
        {...rowsAttr}
        data-out-of-date={anyOutOfDate ? "true" : undefined}
        tabIndex={0}
        aria-label={`Data as of ${asOfLabel}. ${lines.join(". ")}`}
        style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
      >
        {anyOutOfDate ? (
          <span className="data-status-bad" data-status="bad" style={{ display: "inline-flex" }}>
            <StatusGlyph status="bad" />
          </span>
        ) : null}
        Data as of {asOfLabel}
      </span>
      {stale ? (
        <span className="tag-badge tag-warning" style={{ fontSize: 11 }}>
          Stale
        </span>
      ) : null}
    </div>
  );
}
