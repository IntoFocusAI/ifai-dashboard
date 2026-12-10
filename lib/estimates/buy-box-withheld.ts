// Line 2's 24-hour rule (Brian Magazu, 10 Dec 2026): a listing counts as withheld for the Buy Box
// dollar line only once it has been withheld for 24 hours. The hourly Featured Offer reading can flip
// a listing between withheld and present within an hour, and one flip moved Phase 1 by $370K.
//
// The rule, from the client's Buy Box map history (one row each time the listing's Buy Box map row
// changes; its reading is the row as it stood from then on):
//   - every reading in the last 24 hours is withheld, and
//   - the last reading at least 24 hours old is withheld too.
// When readings are missing for part of the window, the readings that exist decide. A listing whose
// history shows no change for the whole look-back has stood withheld all that time and counts.
//
// The Suppressed Listings count (Catalog Health) does not use this: it stays every listing withheld
// in the latest reading. Nothing here names a client: the history table comes from the client's
// settings record (buy_box_history_table).

import { BUY_BOX_WITHHELD_HOURS } from "./benchmarks";
import type { EstimateListingInput } from "./types";

/** Days of history read. Readings land every few hours, so a week leaves every listing a reading before the window. */
export const BUY_BOX_HISTORY_LOOKBACK_DAYS = 7;

const HOUR_MS = 3_600_000;

/** One history reading: the listing, when the row changed, and its Featured Offer state from then on. */
export type BuyBoxHistoryReading = { asin: string; at: string; state: string | null };

/** Whether a listing withheld now has been withheld for the rule's hours, and since when, when known. */
export type WithheldPersistence = { persisted: boolean; since: string | null };

/**
 * For each listing withheld now, whether it passes the 24-hour rule. `readings` are the history rows
 * from `lookbackStart` on, any order. A reading with no state is not a reading and is skipped.
 */
export function withheldPersistence(
  withheldNow: Iterable<string>,
  readings: readonly BuyBoxHistoryReading[],
  now: Date,
  lookbackStart: Date,
  hours: number = BUY_BOX_WITHHELD_HOURS,
): Map<string, WithheldPersistence> {
  const cutoff = now.getTime() - hours * HOUR_MS;
  const byAsin = new Map<string, Array<{ t: number; at: string; withheld: boolean }>>();
  for (const r of readings) {
    const t = Date.parse(r.at);
    if (!r.asin || r.state == null || r.state === "" || !Number.isFinite(t) || t > now.getTime()) continue;
    const list = byAsin.get(r.asin) ?? [];
    list.push({ t, at: r.at, withheld: r.state === "withheld" });
    byAsin.set(r.asin, list);
  }
  const out = new Map<string, WithheldPersistence>();
  for (const asin of withheldNow) {
    const list = (byAsin.get(asin) ?? []).sort((a, b) => a.t - b.t);
    // No change in the whole look-back: it has stood withheld since before it.
    if (list.length === 0) {
      out.set(asin, { persisted: lookbackStart.getTime() <= cutoff, since: null });
      continue;
    }
    let lastOther = -1;
    for (let i = 0; i < list.length; i += 1) if (!list[i]!.withheld) lastOther = i;
    const run = list.slice(lastOther + 1);
    // The latest reading is not withheld: the history has not caught up with today's reading yet.
    if (run.length === 0) {
      out.set(asin, { persisted: false, since: null });
      continue;
    }
    const start = run[0]!;
    // Withheld since a reading inside the look-back that followed a reading that was not.
    if (lastOther >= 0) {
      out.set(asin, { persisted: start.t <= cutoff, since: start.at });
      continue;
    }
    // Every reading in the look-back is withheld: it counts when one of them is at least 24 hours old.
    out.set(asin, { persisted: start.t <= cutoff, since: start.t <= cutoff ? null : start.at });
  }
  return out;
}

/** Sets each withheld listing's 24-hour flag. `null` (history not read) marks every withheld listing unknown. */
export function applyWithheldPersistence(listings: EstimateListingInput[], persistence: Map<string, WithheldPersistence> | null): void {
  for (const l of listings) {
    if (l.buyBoxWithheld !== true) continue;
    const p = persistence?.get(l.asin) ?? null;
    l.buyBoxWithheld24h = persistence ? (p?.persisted ?? false) : null;
    l.buyBoxWithheldSince = p?.since ?? null;
  }
}

/** The client's history table, "schema.table", split. Null when the setting is missing or malformed. */
export function historyTableOf(setting: string | null | undefined): { schema: string; table: string } | null {
  const m = /^([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)$/.exec(setting?.trim() ?? "");
  return m ? { schema: m[1]!, table: m[2]! } : null;
}

/** Enough of supabase-js to read the history table in its own schema. */
export type BuyBoxHistoryClient = {
  schema: (name: string) => {
    from: (table: string) => {
      select: (columns: string) => {
        in: (column: string, values: string[]) => {
          gte: (column: string, value: string) => {
            order: (column: string, options?: { ascending?: boolean }) => {
              range: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
            };
          };
        };
      };
    };
  };
};

const PAGE = 1000;
const MAX_PAGES = 20;
const ASIN_CHUNK = 100;

/**
 * Reads the look-back's history readings for the listings withheld now. Throws when a read fails,
 * so the caller marks the listings unknown rather than counting them on part of the history.
 */
export async function loadBuyBoxHistory(
  client: BuyBoxHistoryClient,
  setting: string,
  asins: readonly string[],
  lookbackStart: Date,
): Promise<BuyBoxHistoryReading[]> {
  const where = historyTableOf(setting);
  if (!where) throw new Error(`buy_box_history_table "${setting}" is not schema.table`);
  const out: BuyBoxHistoryReading[] = [];
  for (let c = 0; c < asins.length; c += ASIN_CHUNK) {
    const chunk = asins.slice(c, c + ASIN_CHUNK) as string[];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data, error } = await client
        .schema(where.schema)
        .from(where.table)
        .select("entity_key,updated_at,state:row_data->>featured_offer_state")
        .in("entity_key", chunk)
        .gte("updated_at", lookbackStart.toISOString())
        .order("updated_at", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error(`${setting}: ${error.message}`);
      const batch = (Array.isArray(data) ? data : []) as Array<{ entity_key: string; updated_at: string; state: string | null }>;
      for (const r of batch) out.push({ asin: r.entity_key, at: r.updated_at, state: r.state ?? null });
      if (batch.length < PAGE) break;
    }
  }
  return out;
}
