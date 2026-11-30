/**
 * MAP violation duration (FDD R-09): how long a listing has been below MAP.
 *
 * Read from `canvas_map_violation_runs` (migration 20261130120000), one row per listing and
 * channel that is below MAP now, refreshed hourly. Channel is `amazon` or a retailer slug.
 * - `below_since` starts the current unbroken run below MAP on that channel.
 * - `started_before_history` means the run began before the change history does, so the run is
 *   at least that long ("41+ days").
 * - `below_days_30d` of `tracked_days_30d` adds up every run in the last 30 days, because Amazon
 *   prices often move above and below MAP within a week.
 *
 * A listing's duration is its longest current run across channels. The tooltip names each channel.
 * When the read fails (or the view is not applied yet) the column is left out, never shown as 0.
 */

import { getCanvasSupabase } from "../supabase/canvas-client";
import { mapAsinKey } from "./portfolio-retail";

export const MAP_DURATION_VIEW = "canvas_map_violation_runs";
export const MAP_DURATION_LABEL = "Below MAP for";
const COLUMNS = "asin,channel,below_since,history_from,started_before_history,below_days_30d,tracked_days_30d";
const ASIN_CHUNK = 150;
const DAY_MS = 86_400_000;

export type MapDurationRow = {
  asin: string;
  channel: string;
  below_since: string | null;
  history_from: string | null;
  started_before_history: boolean | null;
  below_days_30d: number | string | null;
  tracked_days_30d: number | string | null;
};

export type MapDurationLookup = ReadonlyMap<string, readonly MapDurationRow[]>;

export type ChannelDuration = {
  channel: string;
  name: string;
  since: string;
  days: number;
  atLeast: boolean;
  belowDays30: number | null;
  trackedDays30: number | null;
};

export type ListingDuration = {
  /** Whole days of the longest current run (at least 0). */
  days: number;
  atLeast: boolean;
  channels: ChannelDuration[];
};

function finite(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function mapDurationLookup(rows: readonly MapDurationRow[]): MapDurationLookup {
  const out = new Map<string, MapDurationRow[]>();
  for (const row of rows) {
    const key = mapAsinKey(row.asin);
    if (!key) continue;
    const list = out.get(key) ?? [];
    list.push(row);
    out.set(key, list);
  }
  return out;
}

/** The listing's current runs below MAP, longest first. Null when no channel is below MAP. */
export function listingDuration(
  asin: string,
  lookup: MapDurationLookup,
  channelName: (channel: string) => string,
  now: number,
): ListingDuration | null {
  const key = mapAsinKey(asin);
  const rows = key ? lookup.get(key) : undefined;
  if (!rows?.length) return null;
  const channels: ChannelDuration[] = [];
  for (const row of rows) {
    const start = row.below_since ? Date.parse(row.below_since) : Number.NaN;
    if (!Number.isFinite(start)) continue;
    channels.push({
      channel: row.channel,
      name: channelName(row.channel),
      since: row.below_since as string,
      days: Math.max(0, Math.floor((now - start) / DAY_MS)),
      atLeast: row.started_before_history === true,
      belowDays30: finite(row.below_days_30d),
      trackedDays30: finite(row.tracked_days_30d),
    });
  }
  if (!channels.length) return null;
  channels.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  return { days: channels[0].days, atLeast: channels[0].atLeast, channels };
}

function dayWord(days: number): string {
  return days === 1 ? "day" : "days";
}

/** "Under a day", "12 days", or "41+ days" when the run began before the history. */
export function durationText(duration: ListingDuration): string {
  if (duration.atLeast) return `${duration.days}+ ${dayWord(duration.days)}`;
  if (duration.days < 1) return "Under a day";
  return `${duration.days} ${dayWord(duration.days)}`;
}

function sinceDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(iso),
  );
}

/** One sentence per channel: since when, and days below MAP out of the last 30 on record. */
export function durationTip(duration: ListingDuration): string {
  return duration.channels
    .map((channel) => {
      const since = channel.atLeast
        ? `below MAP since at least ${sinceDay(channel.since)}, when the price history starts`
        : `below MAP since ${sinceDay(channel.since)}`;
      const share =
        channel.belowDays30 != null && channel.trackedDays30 != null && channel.trackedDays30 > 0
          ? `; below MAP ${Math.round(channel.belowDays30)} of the last ${Math.round(channel.trackedDays30)} days`
          : "";
      return `${channel.name}: ${since}${share}.`;
    })
    .join(" ");
}

/** Sort value for the column: the longest current run, in days. */
export function durationSortValue(duration: ListingDuration | null): number | null {
  return duration ? duration.days : null;
}

/**
 * Current runs below MAP for the given listings. Null when the read fails, so the caller leaves
 * the column out rather than showing a duration of zero.
 */
export async function loadMapDurations(asins: readonly string[]): Promise<MapDurationRow[] | null> {
  const keys = [...new Set(asins.map((asin) => mapAsinKey(asin)).filter((key): key is string => key != null))];
  const rows: MapDurationRow[] = [];
  try {
    for (let start = 0; start < keys.length; start += ASIN_CHUNK) {
      const { data, error } = await getCanvasSupabase()
        .from(MAP_DURATION_VIEW)
        .select(COLUMNS)
        .in("asin", keys.slice(start, start + ASIN_CHUNK));
      if (error) return null;
      rows.push(...((data ?? []) as MapDurationRow[]));
    }
    return rows;
  } catch {
    return null;
  }
}
