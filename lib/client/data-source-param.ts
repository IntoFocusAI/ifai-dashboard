/* The staff data-source switch's URL parameter and cookie (core migration Phase 6). Kept apart from
   data-source.ts so proxy.ts can read them without loading the client settings files. */

import { DATA_SOURCES, type DataSource } from "./settings-schema";

/** Query parameter that sets the staff override: ?data=core or ?data=legacy. */
export const DATA_PARAM = "data";
/** Cookie that keeps the staff override across links and reloads. */
export const DATA_SOURCE_COOKIE = "ifai_data_source";

export function parseDataSource(value: unknown): DataSource | null {
  return typeof value === "string" && (DATA_SOURCES as readonly string[]).includes(value) ? (value as DataSource) : null;
}
