/**
 * MAP violation duration (FDD R-09): how long a listing has been below MAP.
 *
 * Read from `canvas_map_violation_runs` (migration 20261130180000), one row per listing and
 * channel that is below MAP now, refreshed hourly. Channel is `amazon` or a retailer slug.
 * - `below_days_30d` of `tracked_days_30d` adds up every run below MAP in the last 30 days.
 * - `below_since` starts the current unbroken run (the streak).
 * - `started_before_history` means the streak began before the change history does, so it is at
 *   least that long.
 *
 * The column leads with days below MAP in the last 30 ("15 of 30 days"), because Amazon prices
 * often move above and below MAP within a week; the current streak is in the tooltip (Brian
 * Magazu, 30 Nov 2026). A listing's figure is its channel with the most days below MAP.
 * When the read fails (or the view is not applied yet) the column is left out, never shown as 0.
 */

import { getCanvasSupabase } from "../supabase/canvas-client";
import { mapAsinKey } from "./portfolio-retail";

export const MAP_DURATION_VIEW = "canvas_map_violation_runs";
export const MAP_DURATION_LABEL = "Below MAP";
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
  /** Start of the current streak below MAP. */
  since: string;
  /** Whole days in the current streak. */
  streakDays: number;
  /** The streak began before the history does. */
  atLeast: boolean;
  /** Days below MAP in the last 30, and the days of history inside those 30. */
  belowDays30: number;
  trackedDays30: number;
};

export type ListingDuration = {
  /** The listing's figure: its channel with the most days below MAP in the last 30. */
  belowDays30: number;
  trackedDays30: number;
  /** Every channel below MAP now, most days below MAP first. */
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

/** The listing's channels below MAP now. Null when no channel is below MAP. */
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
    const tracked = Math.max(0, finite(row.tracked_days_30d) ?? 0);
    channels.push({
      channel: row.channel,
      name: channelName(row.channel),
      since: row.below_since as string,
      streakDays: Math.max(0, Math.floor((now - start) / DAY_MS)),
      atLeast: row.started_before_history === true,
      belowDays30: Math.min(tracked, Math.max(0, finite(row.below_days_30d) ?? 0)),
      trackedDays30: tracked,
    });
  }
  if (!channels.length) return null;
  channels.sort(
    (a, b) => b.belowDays30 - a.belowDays30 || b.streakDays - a.streakDays || a.name.localeCompare(b.name),
  );
  return { belowDays30: channels[0].belowDays30, trackedDays30: channels[0].trackedDays30, channels };
}

function wholeDays(days: number): string {
  if (days > 0 && Math.round(days) === 0) return "Under 1";
  return String(Math.round(days));
}

/** "15 of 30 days": days below MAP out of the days of history in the last 30. */
export function durationText(duration: ListingDuration): string {
  return `${wholeDays(duration.belowDays30)} of ${Math.round(duration.trackedDays30)} days`;
}

function sinceDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(iso),
  );
}

function streakPhrase(channel: ChannelDuration): string {
  const unit = channel.streakDays === 1 ? "day" : "days";
  const since = sinceDay(channel.since);
  if (channel.atLeast) {
    return `current streak at least ${channel.streakDays} ${unit}, since ${since}, when the price history starts`;
  }
  if (channel.streakDays < 1) return `current streak under a day, since ${since}`;
  return `current streak ${channel.streakDays} ${unit}, since ${since}`;
}

/** One sentence per channel: days below MAP in the last 30, then the current streak. */
export function durationTip(duration: ListingDuration): string {
  return duration.channels
    .map(
      (channel) =>
        `${channel.name}: below MAP ${wholeDays(channel.belowDays30).toLowerCase()} of the last ` +
        `${Math.round(channel.trackedDays30)} days; ${streakPhrase(channel)}.`,
    )
    .join(" ");
}

/** Sort value for the column: days below MAP in the last 30. */
export function durationSortValue(duration: ListingDuration | null): number | null {
  return duration ? duration.belowDays30 : null;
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
