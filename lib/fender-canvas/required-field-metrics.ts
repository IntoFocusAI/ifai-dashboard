import type { PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { loadFilteredPages } from "@/lib/fender-canvas/full-result-sort";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import {
  loadHeadlineRequiredFieldInputs,
  REQUIRED_FIELD_SPEC_COLUMNS,
  requiredFieldPct,
  requiredFieldsPartial,
  requiredFieldSummary,
  type RequiredFieldSourceRow,
  type RequiredFieldSummary,
} from "@/lib/findability/required-field-coverage";

/**
 * D-05 (decision 221): Amazon attribute completeness counts the listed fields filled against each
 * listing's product type list (public.amazon_required_fields), not the spec check's own 13 fields.
 * The canvas_metrics view still averages the 13-field figure, so the app computes the totals here and
 * puts them on the metrics row the dashboard reads (spec_avg_amazon_pct, spec_amazon_fields_found,
 * spec_amazon_fields_expected). Every figure that reads those columns follows the lists. With no
 * listing judged, or a failed read, the three are null and read Not available*.
 */

type SpecClient = {
  from: (view: string) => {
    select: (
      columns: string,
      options: { count: "exact" },
    ) => {
      order: (column: string) => {
        range: (
          from: number,
          to: number,
        ) => PromiseLike<{ data: unknown; error: { message: string } | null; count: number | null }>;
      };
    };
  };
};

async function readSpecRows(client: SpecClient): Promise<RequiredFieldSourceRow[] | null> {
  const result = await loadFilteredPages<RequiredFieldSourceRow>(async (page, size) => {
    const read = await client
      .from("canvas_spec_readiness")
      .select(REQUIRED_FIELD_SPEC_COLUMNS, { count: "exact" })
      .order("asin")
      .range(page * size, page * size + size - 1);
    return { data: (read.data ?? []) as RequiredFieldSourceRow[], error: read.error, count: read.count };
  });
  return result.error ? null : result.rows;
}

/** The judgment of every Amazon-checked listing, or null when any input did not load. */
export async function loadRequiredFieldRead(canvasClient: unknown): Promise<RequiredFieldSummary | null> {
  const [inputs, rows] = await Promise.all([
    loadHeadlineRequiredFieldInputs(),
    readSpecRows(canvasClient as SpecClient),
  ]);
  if (!inputs || !rows) return null;
  return requiredFieldSummary(rows, inputs);
}

/** The bundle with the D-05 totals on its metrics row. A failed metrics read stays all null. */
export function withRequiredFieldTotals(bundle: CanvasBundle, summary: RequiredFieldSummary | null): CanvasBundle {
  if (bundle.unavailable?.m) return { ...bundle, requiredFields: summary };
  const judged = summary != null && summary.judged > 0 && summary.fieldsExpected > 0;
  return {
    ...bundle,
    requiredFields: summary,
    m: {
      ...bundle.m,
      spec_avg_amazon_pct: requiredFieldPct(summary),
      spec_amazon_fields_found: judged ? summary!.fieldsFound : null,
      spec_amazon_fields_expected: judged ? summary!.fieldsExpected : null,
    },
  };
}

/** The asterisk on Amazon attribute completeness: listings left out of the D-05 count. */
export function requiredFieldBundlePartial(bundle: CanvasBundle): PartialFigure | null {
  return bundle.requiredFields ? requiredFieldsPartial(bundle.requiredFields) : null;
}
