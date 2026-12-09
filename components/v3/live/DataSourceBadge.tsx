"use client";

import { activeDataSource, DATA_PARAM, dataSourceLabel, showsDataSource } from "@/lib/client/data-source";

/** The same page with the other data source: keeps ?client= and swaps ?data=. */
function otherSourceHref(current: "legacy" | "core"): string {
  const params = new URLSearchParams(window.location.search);
  params.set(DATA_PARAM, current === "core" ? "legacy" : "core");
  return `${window.location.pathname}?${params.toString()}`;
}

/**
 * Staff only (core migration Phase 6): which data this page reads, and a link to the other one for
 * comparing. Clients never see it and always read their brand's setting.
 */
export function DataSourceBadge() {
  if (!showsDataSource()) return null;
  const source = activeDataSource();
  return (
    <span data-data-source={source} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-muted)" }}>
      <span>{dataSourceLabel(source)}</span>
      <a href={otherSourceHref(source)} style={{ color: "inherit", textDecoration: "underline" }}>
        {source === "core" ? "show current" : "show core"}
      </a>
    </span>
  );
}
