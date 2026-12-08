"use client";

import type { RequiredFieldRead } from "@/components/v3/live/useRequiredFieldSummary";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import { formatPct, pendingLabel } from "@/lib/fender-canvas/format";
import { NO_MISSING_AMAZON_FIELDS } from "@/lib/fender-canvas/spec-missing-fields";
import { specModelTitle, type CanvasSpecReadinessRow } from "@/lib/fender-canvas/types";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import { productTypePlainName, type ListingRequiredFields } from "@/lib/findability/required-field-coverage";

/**
 * The Amazon listings table's two required-field cells (D-05, decision 221): completeness and the
 * missing fields, each against the list for the listing's Amazon product type. A listing with no list
 * for its type, or not yet read against it, reads Not available* with the reason in its tooltip.
 */

export type RowRequired =
  | { kind: "pending" }
  | { kind: "unavailable"; tip: string }
  | { kind: "judged"; pct: number; missing: { field: string; label: string }[] };

const LISTS_UNAVAILABLE =
  "The required field lists or the listing's Amazon product type did not load, so it is not judged against a list.";

function fromJudgment(judgment: ListingRequiredFields | undefined): RowRequired {
  if (!judgment) return { kind: "unavailable", tip: "The Amazon page was not read on the last spec check." };
  if (judgment.kind === "no_list") {
    return {
      kind: "unavailable",
      tip: `There is no required field list for ${productTypePlainName(judgment.productType)} yet, so this listing is not judged and not counted as complete.`,
    };
  }
  if (judgment.kind === "not_judged") {
    return { kind: "unavailable", tip: "This listing has not been read against a required field list." };
  }
  if (judgment.kind === "not_captured") {
    return {
      kind: "unavailable",
      tip: `This listing has not been read against the ${judgment.list.label} list yet; the spec check reaches it on its regular schedule.`,
    };
  }
  const expected = judgment.list.fields.length;
  return {
    kind: "judged",
    pct: expected > 0 ? (100 * judgment.found) / expected : 0,
    missing: judgment.missing.map((field) => ({ field: field.field, label: field.label })),
  };
}

export function rowRequired(required: RequiredFieldRead, asin: string): RowRequired {
  if (required.phase === "loading") return { kind: "pending" };
  if (required.phase === "unavailable") return { kind: "unavailable", tip: LISTS_UNAVAILABLE };
  return fromJudgment(required.summary.byAsin.get(asin.trim()));
}

/** Sort and search read what the cells show. */
export function requiredSortValue(required: RequiredFieldRead) {
  return (row: CanvasSpecReadinessRow, columnId: string): SortInput => {
    if (columnId === "asin") return row.asin.trim() || null;
    if (columnId === "model") return specModelTitle(row.title) || null;
    const cell = rowRequired(required, row.asin);
    if (cell.kind !== "judged") return null;
    if (columnId === "amazon") return cell.pct;
    return cell.missing.length ? cell.missing.map((field) => field.label).join(", ") : null;
  };
}

function NotAvailable({ tip }: { tip: string }) {
  return (
    <FigureTip title="Not judged" desc={tip} testId="amazon-specs-row-not-judged">
      {READ_NOT_AVAILABLE}
    </FigureTip>
  );
}

export function RequiredCompletenessCell({ cell }: { cell: RowRequired }) {
  if (cell.kind === "pending") return <td>{pendingLabel()}</td>;
  if (cell.kind === "unavailable") return <td><NotAvailable tip={cell.tip} /></td>;
  return <td data-amazon-required-pct={cell.pct.toFixed(1)}>{formatPct(cell.pct)}</td>;
}

export function RequiredMissingCell({ cell }: { cell: RowRequired }) {
  if (cell.kind === "pending") return <td>{pendingLabel()}</td>;
  if (cell.kind === "unavailable") return <td><NotAvailable tip={cell.tip} /></td>;
  if (cell.missing.length === 0) return <td>{NO_MISSING_AMAZON_FIELDS}</td>;
  return (
    <td>
      {cell.missing.map((field) => (
        <span key={field.field} className="tag-badge tag-neutral spec-field-pill" data-spec-field={field.field}>
          {field.label}
        </span>
      ))}
    </td>
  );
}
