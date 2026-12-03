// The Briefing card "Monthly potential lost brand revenue": Phase 1 divided by 12 (Brian, 18 Nov 2026).
// Same inputs, sources, coverage and confidence as Phase 1; only the period changes.

import type { EstimateLineId, EstimateRange, EstimateResult, SalesSource, SalesSourceSplit } from "./types";

export const MONTHS_PER_YEAR = 12;

export const MONTHLY_POTENTIAL_TITLE = "Monthly potential lost brand revenue";

/**
 * A yearly line shown a month (Priorities' "$25.1K a month"): the same inputs, sources, coverage,
 * confidence and asterisk, with the range and the split by sales source divided by 12 and the
 * formula saying so. `round` rounds the range to whole dollars (the Briefing card). A line with no
 * range stays Not available*.
 */
export function perMonth(
  result: EstimateResult,
  options: { lineId?: EstimateLineId; title?: string; formulaLead?: string; round?: boolean } = {},
): EstimateResult {
  const div = (value: number) => (options.round ? Math.round(value / MONTHS_PER_YEAR) : value / MONTHS_PER_YEAR);
  const range: EstimateRange | null =
    result.status === "estimated" && result.range
      ? { low: div(result.range.low), mid: div(result.range.mid), high: div(result.range.high) }
      : null;
  // The split by sales source is divided too, so its parts still add to this figure.
  const salesSources = Object.fromEntries(
    (Object.keys(result.trail.salesSources) as SalesSource[]).map((key) => {
      const { estimate, ...rest } = result.trail.salesSources[key];
      return [key, estimate != null ? { ...rest, estimate: estimate / MONTHS_PER_YEAR } : rest];
    }),
  ) as SalesSourceSplit;
  const { trail } = result;
  const lineId = options.lineId ?? result.lineId;
  return {
    ...result,
    lineId,
    status: range ? "estimated" : "not_available",
    range,
    trail: {
      ...trail,
      lineId,
      title: options.title ?? `${trail.title}, a month`,
      means: trail.means.replace("in a year", "in a month"),
      formula: `${options.formulaLead ?? "The yearly figure divided by 12."} ${trail.formula}`,
      salesSources,
    },
  };
}

/** Phase 1 divided by 12, with the same range, asterisk, and trail. Not available* when Phase 1 is. */
export function estimateMonthlyPotential(phase1: EstimateResult): EstimateResult {
  const monthly = perMonth(phase1, { lineId: "monthly_potential", title: MONTHLY_POTENTIAL_TITLE, formulaLead: "Phase 1 divided by 12.", round: true });
  return {
    lineId: monthly.lineId,
    status: monthly.status,
    range: monthly.range,
    label: "analyst estimate",
    asterisk: phase1.asterisk,
    countsInTotal: false,
    trail: monthly.trail,
  };
}
