import { cookies } from "next/headers";
import { staffDataSourceOverride, type DataSource } from "./data-source";
import { DATA_SOURCE_COOKIE } from "./data-source-param";

/**
 * Server half of lib/client/data-source.ts: this request's staff override from its cookie, or null
 * for anyone who is not staff. Pass session.isIntoFocusAdmin.
 */
export async function requestDataSourceOverride(isStaff: boolean): Promise<DataSource | null> {
  if (!isStaff) return null;
  const store = await cookies();
  return staffDataSourceOverride(true, store.get(DATA_SOURCE_COOKIE)?.value);
}
