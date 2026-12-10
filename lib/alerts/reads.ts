/**
 * The daily job's reads, for the active client (wrap in runWithClient and runWithViewerToken). Each
 * reads a view or table the dashboard already reads, with the same filters; no figure is recomputed
 * in SQL (decision 242). A failed read throws, so the job saves nothing partial for the client.
 */

import { historyTableOf } from "@/lib/estimates/buy-box-withheld";
import { getCanvasSupabase, getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import type { StockStretch } from "@/lib/story/cards";
import type { SavedDay } from "./check";
import type { HistoryRow } from "./replay";
import type { ListingReading, SavedBuyBox } from "./rules";
import type { DailyListingLine } from "./types";

const PAGE = 1000;

type Page = { data: unknown; error: { message: string } | null };

async function pages<T>(label: string, read: (from: number, to: number) => PromiseLike<Page>, maxPages = 400): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await read(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    const batch = (Array.isArray(data) ? data : []) as T[];
    out.push(...batch);
    if (batch.length < PAGE) return out;
  }
  throw new Error(`${label}: more than ${maxPages * PAGE} rows`);
}

/** The latest Featured Offer reading per listing (canvas_retail_listings, the Suppressed Listings read). */
export async function readListingReadings(): Promise<ListingReading[]> {
  const rows = await pages<{ asin: string; title: string | null; featured_offer_state: string | null; featured_offer_checked_at: string | null; featured_offer_last_error: string | null }>(
    "canvas_retail_listings",
    (from, to) => getCanvasSupabase().from("canvas_retail_listings").select("asin,title,featured_offer_state,featured_offer_checked_at,featured_offer_last_error").order("asin").range(from, to),
  );
  return rows.map((r) => ({ asin: r.asin, title: r.title, state: r.featured_offer_state, checkedAt: r.featured_offer_checked_at, lastError: r.featured_offer_last_error }));
}

/** The Out of Stock tab's stretches (canvas_listing_offer_state_v2) touching the last `days` days: the stock card's own read (useStoryStock). */
export async function readStockStretches(end: string, days: number): Promise<StockStretch[]> {
  const from = new Date(Date.parse(`${end}T00:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  return pages<StockStretch>("canvas_listing_offer_state_v2", (f, t) =>
    getCanvasSupabase().from("canvas_listing_offer_state_v2").select("asin,start_day,end_day,ongoing").eq("state", "out_of_stock").gte("end_day", from).order("asin").order("start_day").range(f, t),
  );
}

/** The client's Buy Box history (the table line 2's 24-hour rule reads), every listing, from `since`. */
export async function readBuyBoxHistory(setting: string | null | undefined, since: Date): Promise<HistoryRow[]> {
  const where = historyTableOf(setting);
  if (!where) throw new Error(`buy_box_history_table "${setting ?? ""}" is not schema.table`);
  const client = getPublicCanvasSupabase();
  const rows = await pages<{ entity_key: string; updated_at: string; state: string | null; checked: string | null; err: string | null }>(
    setting!,
    (f, t) =>
      client
        .schema(where.schema)
        .from(where.table)
        .select("entity_key,updated_at,state:row_data->>featured_offer_state,checked:row_data->>featured_offer_checked_at,err:row_data->>featured_offer_last_error")
        .gte("updated_at", since.toISOString())
        .order("updated_at")
        .order("entity_key")
        .range(f, t),
    2000,
  );
  return rows.map((r) => ({ asin: r.entity_key, at: r.updated_at, state: r.state, checkedAt: r.checked, lastError: r.err }));
}

type LineRow = {
  asin: string;
  line_id: string;
  title: string | null;
  state: string | null;
  state_since: string | null;
  counted: boolean;
  low: number | string | null;
  mid: number | string | null;
  high: number | string | null;
  if_withheld_mid: number | string | null;
  rate_source: string | null;
};
const n = (v: number | string | null) => (v == null ? null : Number(v));

/** One saved day for a client (set-aside key), or null when that day was not saved. */
export async function readSavedDay(clientKey: string, day: string): Promise<SavedDay | null> {
  const client = getPublicCanvasSupabase();
  const rows = await pages<LineRow>("canvas_daily_listing_lines", (f, t) =>
    client.from("canvas_daily_listing_lines").select("asin,line_id,title,state,state_since,counted,low,mid,high,if_withheld_mid,rate_source").eq("client_key", clientKey).eq("day", day).order("asin").order("line_id").range(f, t),
  );
  if (rows.length === 0) return null;
  const lines: DailyListingLine[] = rows.map((r) => ({
    clientKey,
    day,
    asin: r.asin,
    lineId: r.line_id as DailyListingLine["lineId"],
    title: r.title,
    state: r.state as DailyListingLine["state"],
    stateSince: r.state_since,
    counted: r.counted,
    low: n(r.low),
    mid: n(r.mid),
    high: n(r.high),
    ifWithheldMid: n(r.if_withheld_mid),
    rateSource: r.rate_source,
  }));
  const commit = await client.from("canvas_daily_figures").select("commit_sha").eq("client_key", clientKey).eq("day", day).eq("figure_key", "line:phase_1").maybeSingle();
  return {
    day,
    lines,
    buyBox: new Map(lines.filter((l) => l.lineId === "buy_box").map((l) => [l.asin, l as SavedBuyBox])),
    commitSha: (commit.data as { commit_sha?: string | null } | null)?.commit_sha ?? null,
  };
}

/** The latest saved day before `day`, or null. */
export async function readLatestSavedDayBefore(clientKey: string, day: string): Promise<string | null> {
  const { data, error } = await getPublicCanvasSupabase().from("canvas_daily_figures").select("day").eq("client_key", clientKey).eq("figure_key", "line:buy_box").lt("day", day).order("day", { ascending: false }).limit(1);
  if (error) throw new Error(`canvas_daily_figures: ${error.message}`);
  return ((data ?? []) as Array<{ day: string }>)[0]?.day ?? null;
}
