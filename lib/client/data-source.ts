/* Which data the dashboard reads for the brand on screen (core migration Phase 6).

   Each client's settings name its source: data_source "legacy" (its own schema, the default) or
   "core" (the shared core_read schema; lib/client/core-read.ts). IntoFocus staff can override it
   to compare the two: `?data=core` or `?data=legacy` on any dashboard URL sets a cookie (proxy.ts),
   and the choice holds until changed. Anyone who is not staff always reads the client's setting:
   the server drops their cookie before the page or a route reads it.

   Browser: the dashboard layout hands over the staff override (seedBrowserDataSource).
   Server: a route runs its reads inside runWithDataSource (lib/client/server-client.ts). */

import { activeClientSettings } from "./active-client";
import { parseDataSource } from "./data-source-param";
import type { ClientSettings, DataSource } from "./settings-schema";

export { DATA_PARAM, DATA_SOURCE_COOKIE, parseDataSource } from "./data-source-param";
export type { DataSource };

/** The client's own setting; a settings file without data_source reads legacy. */
export function clientDataSource(settings: ClientSettings): DataSource {
  return settings.data_source ?? "legacy";
}

/** The override a viewer gets from their cookie: staff only, null for everyone else. */
export function staffDataSourceOverride(isStaff: boolean, cookieValue: unknown): DataSource | null {
  return isStaff ? parseDataSource(cookieValue) : null;
}

/** The source a page reads: the staff override when there is one, else the client's setting. */
export function effectiveDataSource(settings: ClientSettings, override: DataSource | null): DataSource {
  return override ?? clientDataSource(settings);
}

type Seed = { override: DataSource | null; staff: boolean };
let browserSeed: Seed = { override: null, staff: false };

/** Browser only: the override and staff flag the server checked for this viewer. */
export function seedBrowserDataSource(seed: Seed): void {
  if (typeof window === "undefined") return;
  browserSeed = { override: seed.staff ? seed.override : null, staff: seed.staff };
}

type SourceStore = { getStore(): DataSource | null | undefined };

/** The override a server route set for this request (runWithDataSource); undefined outside one. */
function serverOverride(): DataSource | null | undefined {
  const store = (globalThis as { __ifaiServerDataSource?: SourceStore }).__ifaiServerDataSource;
  return store?.getStore();
}

/** The source for the brand on screen (or the request's brand, on the server). */
export function activeDataSource(): DataSource {
  const settings = activeClientSettings();
  if (typeof window === "undefined") return effectiveDataSource(settings, serverOverride() ?? null);
  return effectiveDataSource(settings, browserSeed.override);
}

/** True when the viewer is IntoFocus staff, so the page shows which data it reads. */
export function showsDataSource(): boolean {
  return typeof window !== "undefined" && browserSeed.staff;
}

/** Plain words for the staff indicator. */
export function dataSourceLabel(source: DataSource): string {
  return source === "core" ? "Data: core (preview)" : "Data: current";
}

/** Test hook. */
export function resetDataSourceForTests(seed: Seed = { override: null, staff: false }): void {
  browserSeed = seed;
}
