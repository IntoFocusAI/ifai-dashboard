"use client";

import { useEffect, useState } from "react";
import { activeClientKey } from "@/lib/client/active-client";
import { loadStockLossRows, type StockLossRow } from "@/lib/fender-canvas/stock-loss";
import { stockDay, type StockStretch } from "@/lib/story/cards";
import { getCanvasSupabase } from "@/lib/supabase/canvas-client";

/** Days of stock history the card's trend draws. */
export const STOCK_TREND_DAYS = 90;
const PAGE = 1000;
const MAX_PAGES = 20;

export type StoryStockRead =
  | { phase: "loading" }
  | { phase: "error" }
  | { phase: "ready"; rows: StockLossRow[]; end: string | null; stretches: StockStretch[] | null };

/**
 * The Out of Stock tab's stretches (canvas_listing_offer_state_v2, the view its listing drawer
 * reads) that touch the trend's days. Null when the read fails: the card keeps its figure and
 * draws no trend.
 */
async function readStretches(end: string): Promise<StockStretch[] | null> {
  const from = new Date(Date.parse(`${end}T00:00:00Z`) - (STOCK_TREND_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows: StockStretch[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await getCanvasSupabase()
      .from("canvas_listing_offer_state_v2")
      .select("asin,start_day,end_day,ongoing")
      .eq("state", "out_of_stock")
      .gte("end_day", from)
      .order("asin")
      .order("start_day")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) return null;
    const batch = (data ?? []) as StockStretch[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
  return null;
}

async function readStock(): Promise<StoryStockRead> {
  // The same rows the Out of Stock tab and the plan read (loadStockLossRows). The card counts them
  // against all monitored listings, the Retail Overview's base (StoryCardLive).
  const stock = await loadStockLossRows();
  if (!stock.available) return { phase: "error" };
  const end = stockDay(stock.rows);
  const stretches = end ? await readStretches(end).catch(() => null) : null;
  return { phase: "ready", rows: stock.rows, end, stretches };
}

// One read per client while the page is open: hovering Catalog Health again does not read again.
const reads = new Map<string, Promise<StoryStockRead>>();

/** Catalog Health's card read: the Out of Stock rows, then Keepa's daily stretches for the trend. */
export function useStoryStock(): StoryStockRead {
  const [read, setRead] = useState<StoryStockRead>({ phase: "loading" });
  useEffect(() => {
    let cancelled = false;
    const key = activeClientKey();
    let pending = reads.get(key);
    if (!pending) {
      pending = readStock().catch((): StoryStockRead => ({ phase: "error" }));
      reads.set(key, pending);
    }
    void pending.then((next) => {
      if (next.phase === "error") reads.delete(key);
      if (!cancelled) setRead(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return read;
}
