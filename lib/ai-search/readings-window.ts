import type { OutcomeRow, ReadingsClient } from "@/lib/ai-search/answer-readings";
import { createReadLimit } from "@/lib/ai-search/read-limit";

/**
 * One read of public.ai_answer_reading_outcomes for a whole date window, shared by every run in it.
 *
 * Each run used to ask for its own time span. The spans of a window overlap and every page of 1,000
 * rows ran the function again: 75 requests for a 30-day Fender window. Here the window's span is read
 * once (in pages, because the API returns at most 1,000 rows a request), and each run takes its rows
 * out of that read.
 *
 * A run gets exactly the rows its own read returned: the readings whose called_at falls in the run's
 * span [from, to), in the function's order (called_at, call_id). So no figure can move. When the
 * window read does not cover a run's span, is older than WINDOW_READ_TTL_MS, or failed, the run reads
 * its own span as before.
 *
 * Held in the browser only, for one page load. A server never keeps one: each request reads as its
 * own signed-in user.
 */

export type ReadingSpan = { from: string; to: string };

const PAGE = 1000;
/** 200,000 readings. Past this the window read fails, and each run reads its own span. */
const MAX_WINDOW_PAGES = 200;
/** A window read serves the runs loaded with it. A run read later asks again, so new readings show. */
export const WINDOW_READ_TTL_MS = 120_000;

const OUTCOME_FIELDS = ["call_id", "prompt_key", "question_type", "status", "recommended_brand", "pick_rule", "certainty", "outcome"];

/** One row of the function as the dashboard keeps it, or null for a row it does not understand. */
export function outcomeRowOf(raw: Record<string, unknown> | null | undefined): OutcomeRow | null {
  if (typeof raw?.call_id !== "string" || typeof raw.status !== "string") return null;
  return Object.fromEntries(OUTCOME_FIELDS.map((k) => [k, raw[k] ?? null])) as OutcomeRow;
}

const STAMP = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

/**
 * A database timestamp as whole milliseconds, rounded down. The spans are whole milliseconds, so
 * comparing the rounded-down value gives the same answer as the database's microsecond compare.
 */
export function stampMs(value: unknown): number {
  const match = typeof value === "string" ? STAMP.exec(value.trim()) : null;
  if (!match) return NaN;
  const [, day, time, fraction = "", zone = "Z"] = match;
  const offset = zone === "Z" ? "Z" : zone.length === 3 ? `${zone}:00` : zone.length === 5 ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone;
  return Date.parse(`${day}T${time}.${fraction.padEnd(3, "0").slice(0, 3)}${offset}`);
}

type TimedRow = { at: number; row: OutcomeRow };

type WindowRead = { from: number; to: number; startedAt: number; rows: Promise<TimedRow[]> };

type PageResult = { data: unknown; error: { message: string } | null; count?: number | null };

const pageLimit = createReadLimit(4);

/** One page of the span. `paged` is false for a client that returns every row at once (a test client). */
function pageOf(
  client: ReadingsClient,
  clientKey: string,
  span: ReadingSpan,
  page: number,
  counted: boolean,
): { result: PromiseLike<PageResult>; paged: boolean } {
  const args = { p_client_key: clientKey, p_from: span.from, p_to: span.to };
  const call = counted ? client.rpc("ai_answer_reading_outcomes", args, { count: "exact" }) : client.rpc("ai_answer_reading_outcomes", args);
  return call.range ? { result: call.range(page * PAGE, page * PAGE + PAGE - 1), paged: true } : { result: call, paged: false };
}

function timed(data: unknown): TimedRow[] {
  if (!Array.isArray(data)) throw new Error("readings read failed");
  const rows: TimedRow[] = [];
  for (const raw of data as Array<Record<string, unknown>>) {
    const row = outcomeRowOf(raw);
    if (!row) continue;
    const at = stampMs(raw.called_at);
    if (Number.isNaN(at)) throw new Error("a reading has no call time");
    rows.push({ at, row });
  }
  return rows;
}

/**
 * Every reading in the span, in the function's order. The first page asks for the row count, so the
 * remaining pages are read side by side. Without a count (a test client), pages are read one after
 * another until a short one. Rejects when a page fails or the pages do not add up to the count.
 */
async function readWindowRows(client: ReadingsClient, clientKey: string, span: ReadingSpan): Promise<TimedRow[]> {
  const rowsOf = (result: PageResult): unknown[] => {
    if (result.error || !Array.isArray(result.data)) throw new Error(result.error?.message ?? "readings read failed");
    return result.data;
  };
  const opening = pageOf(client, clientKey, span, 0, true);
  const first = await opening.result;
  const pages: unknown[][] = [rowsOf(first)];
  const total = typeof first.count === "number" ? first.count : null;
  if (opening.paged && pages[0].length === PAGE) {
    if (total !== null) {
      const count = Math.ceil(total / PAGE);
      if (count > MAX_WINDOW_PAGES) throw new Error("too many readings for one window read");
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, count - 1) }, (_, index) => pageLimit(() => pageOf(client, clientKey, span, index + 1, false).result)),
      );
      for (const result of rest) pages.push(rowsOf(result));
    } else {
      for (let page = 1; ; page += 1) {
        if (page >= MAX_WINDOW_PAGES) throw new Error("too many readings for one window read");
        const rows = rowsOf(await pageOf(client, clientKey, span, page, false).result);
        pages.push(rows);
        if (rows.length < PAGE) break;
      }
    }
  }
  const rows = pages.flat();
  // A reading written between two pages would shift the rows; then every run reads its own span.
  if (opening.paged && total !== null && rows.length !== total) throw new Error("the readings changed during the read");
  return timed(rows);
}

/** The rows a run's own read returns: called_at in [from, to), later rows winning a repeated call id. */
function rowsInSpan(rows: readonly TimedRow[], from: number, to: number): Map<string, OutcomeRow> {
  const out = new Map<string, OutcomeRow>();
  for (const { at, row } of rows) {
    if (at >= from && at < to) out.set(row.call_id, row);
  }
  return out;
}

export type WindowReadings = {
  /** Starts one read of the span, unless a read still in use already covers it. */
  preload: (client: ReadingsClient, clientKey: string, span: ReadingSpan) => void;
  /** The run's readings from a window read that covers its span, or null when none does. Rejects when that read failed. */
  outcomesFor: (clientKey: string, span: ReadingSpan) => Promise<Map<string, OutcomeRow>> | null;
};

export function createWindowReadings(now: () => number = Date.now): WindowReadings {
  const reads = new Map<string, WindowRead[]>();
  const covering = (clientKey: string, from: number, to: number): WindowRead | null => {
    const fresh = (reads.get(clientKey) ?? []).filter((read) => now() - read.startedAt < WINDOW_READ_TTL_MS);
    reads.set(clientKey, fresh);
    return fresh.find((read) => read.from <= from && to <= read.to) ?? null;
  };
  return {
    preload(client, clientKey, span) {
      const from = Date.parse(span.from);
      const to = Date.parse(span.to);
      if (Number.isNaN(from) || Number.isNaN(to) || from >= to || covering(clientKey, from, to)) return;
      const rows = readWindowRows(client, clientKey, span);
      // A failed read is noticed by the run that asks for it; nothing is thrown here.
      rows.catch(() => {});
      reads.get(clientKey)?.push({ from, to, startedAt: now(), rows });
    },
    outcomesFor(clientKey, span) {
      const from = Date.parse(span.from);
      const to = Date.parse(span.to);
      if (Number.isNaN(from) || Number.isNaN(to)) return null;
      const read = covering(clientKey, from, to);
      return read ? read.rows.then((rows) => rowsInSpan(rows, from, to)) : null;
    },
  };
}

/** The browser's window reads for this page load. Null on a server, which holds none. */
export const browserWindowReadings: WindowReadings | null = typeof window === "undefined" ? null : createWindowReadings();
