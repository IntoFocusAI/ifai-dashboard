/**
 * D-09: why an unchecked Findability listing was not checked, in plain operator words.
 *
 * Order (the first match wins):
 *   1. A stored failure flag: blocked, timeout, parse failure, unsupported.
 *   2. A stored skip from the collector (latest_skip_reason; needs migration
 *      20261130160000_findability_unchecked_reasons.sql and a collector that writes it).
 *   3. A stored error on the listing's latest attempt (latest_failure).
 *   4. The stored explanation.
 *   5. No attempt stored at all (counts_as_attempted = false): added after the newest check,
 *      or never checked, dated from catalog_added_at when the view carries it.
 *   6. Otherwise "Reason not recorded".
 *
 * The label is short for the Reason column; the detail is the tooltip and the export's second line.
 */

import type { FindabilityRow } from "@/lib/findability/outcomes";

export const REASON_NOT_RECORDED = "Reason not recorded";

export type UncheckedReason = {
  /** Which rule matched. Stable for tests and for grouping. */
  code:
    | "blocked"
    | "timeout"
    | "parse_failure"
    | "unsupported"
    | "skipped"
    | "check_failed"
    | "stored_explanation"
    | "added_after_check"
    | "never_checked"
    | "not_recorded";
  label: string;
  /** Plain-language detail for the tooltip. Empty when the label says it all. */
  detail: string;
};

/** Collector skip codes (see the migration) and their on-screen words. */
export const SKIP_REASON_LABEL: Record<string, string> = {
  batch_aborted: "Run stopped: site failing",
  time_budget: "Run ran out of time",
  no_identifier: "Nothing to search with",
  out_of_scope: "Outside the check",
  site_blocked: "Blocked",
};

const SKIP_REASON_DETAIL: Record<string, string> = {
  batch_aborted:
    "Most listings in this run were blocked or timed out, so the run saved no results and this listing kept no reading.",
  time_budget: "The run reached its time limit before it got to this listing.",
  no_identifier: "The listing has no brand SKU, barcode, or usable title to search the brand site with.",
  out_of_scope: "The check does not cover this kind of listing.",
  site_blocked: "The brand site showed a bot check, so no page could be read.",
};

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function day(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : DAY.format(date);
}

function text(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  return trimmed === "None" ? "" : trimmed;
}

function state(row: FindabilityRow): string {
  return row.latest_state?.trim() ?? "";
}

function withError(base: string, row: FindabilityRow): string {
  const error = text(row.latest_failure);
  return error ? `${base} Stored error: ${error}` : base;
}

export function uncheckedReasonDetail(row: FindabilityRow): UncheckedReason {
  if (row.counts_as_blocked === true || state(row) === "blocked") {
    return { code: "blocked", label: "Blocked", detail: withError("The brand site blocked the last attempt (a bot check or a rate limit), so this listing was not checked.", row) };
  }
  if (row.counts_as_timeout === true || state(row) === "timeout") {
    return { code: "timeout", label: "Timeout", detail: withError("The brand site's pages did not load on the last attempt.", row) };
  }
  if (row.counts_as_parse_failure === true || state(row) === "parse_failure") {
    return { code: "parse_failure", label: "Parse failure", detail: withError("The page loaded but could not be read.", row) };
  }
  if (row.counts_as_unsupported === true || state(row) === "unsupported_product_type") {
    return { code: "unsupported", label: "Unsupported", detail: "The check does not cover this product type." };
  }

  const skip = text(row.latest_skip_reason);
  if (skip) {
    const when = day(row.latest_skip_at);
    const parts = [SKIP_REASON_DETAIL[skip] ?? "", text(row.latest_skip_detail), when ? `Skipped ${when}.` : ""];
    return {
      code: "skipped",
      label: SKIP_REASON_LABEL[skip] ?? skip.replaceAll("_", " "),
      detail: parts.filter(Boolean).join(" "),
    };
  }

  const failure = text(row.latest_failure);
  if (failure) return { code: "check_failed", label: "Check failed", detail: failure };

  const stored = text(row.explanation);
  if (stored) return { code: "stored_explanation", label: stored, detail: "" };

  if (row.counts_as_attempted === false) {
    const added = day(row.catalog_added_at);
    const newest = day(row.newest_check_at);
    const addedAt = row.catalog_added_at ? new Date(row.catalog_added_at).getTime() : NaN;
    const newestAt = row.newest_check_at ? new Date(row.newest_check_at).getTime() : NaN;
    if (added && newest && addedAt > newestAt) {
      return {
        code: "added_after_check",
        label: "Added after the latest check",
        detail: `Added to the catalog ${added}. The newest stored check ran ${newest}.`,
      };
    }
    return {
      code: "never_checked",
      label: "Never checked",
      detail: added
        ? `In the catalog since ${added}. The check has never stored a result for this listing.`
        : "The check has never stored a result for this listing.",
    };
  }

  return { code: "not_recorded", label: REASON_NOT_RECORDED, detail: "" };
}

/** The Reason column's text. */
export function uncheckedReason(row: FindabilityRow): string {
  return uncheckedReasonDetail(row).label;
}

/** The newest stored attempt time across the read, or null. Unchecked rows have no attempt time. */
export function newestAttemptAt(rows: readonly FindabilityRow[]): string | null {
  let best: string | null = null;
  let bestAt = -Infinity;
  for (const row of rows) {
    const at = row.latest_attempt_at ? new Date(row.latest_attempt_at).getTime() : NaN;
    if (Number.isFinite(at) && at > bestAt) {
      bestAt = at;
      best = row.latest_attempt_at;
    }
  }
  return best;
}
