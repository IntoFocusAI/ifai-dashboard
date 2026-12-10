import type { CitationEvidence } from "@/lib/ai-search/citations";
import { categoryLabel, cleanPrompt, engineLabel, modelLabel, rowOutcomeLabel } from "@/lib/ai-search/run-metrics";
import type { AiCallRow } from "@/lib/ai-search/types";
import { whyNotBrand } from "@/lib/ai-search/why-not-brand";
import { csvDocument, provenanceRows } from "@/lib/export/csv";
import { formatCheckedAt } from "@/lib/fender-canvas/featured-offer-copy";
import { formatInt } from "@/lib/fender-canvas/format";

/*
 * The CSV behind "Every answer a competitor led" on Competitive Radar > Competitor Wins. It is made
 * in the browser from the answers the list already holds, so the file lists exactly the answers the
 * list counts (every answer in the current filter, not only the rows drawn) and reads nothing more.
 */

/** The file stem and the download button's id: "competitor-wins-answers-2026-12-10.csv". */
export const COMPETITOR_ANSWERS_EXPORT_TABLE = "competitor-wins-answers";

export const COMPETITOR_ANSWERS_HEADER = [
  "Date",
  "Engine",
  "Model",
  "Category",
  "Question",
  "Competitor that led",
  "Outcome for the brand",
  "Key sentence",
  "Cited pages",
] as const;

/** One answer: the sentence and pages come from the same stored answer and citations the row shows. */
export function competitorAnswerCells(row: AiCallRow, pages: readonly CitationEvidence[]): string[] {
  const view = whyNotBrand({
    answerText: row.answer_text,
    winner: row.primary_brand,
    pages: pages.map((page) => ({ href: page.rawUrl, label: page.title || page.domain })),
  });
  return [
    row.created_at ? row.created_at.slice(0, 10) : "",
    engineLabel(row.engine),
    modelLabel(row.model),
    categoryLabel(row.category),
    cleanPrompt(row.prompt),
    row.primary_brand ?? "",
    rowOutcomeLabel(row),
    view.summary,
    view.pages.map((page) => page.href).join("; "),
  ];
}

/** The four provenance rows, the header, then one row per answer in the current filter, in list order. */
export function competitorAnswersCsv(input: {
  rows: readonly AiCallRow[];
  total: number;
  pagesBySim: ReadonlyMap<string, readonly CitationEvidence[]>;
  /** The date pill and engine switch words, and the rival picked, if any. */
  filter: string;
}): string {
  const newest = input.rows.reduce<string | null>(
    (latest, row) => (row.created_at && (!latest || row.created_at > latest) ? row.created_at : latest),
    null,
  );
  return csvDocument([
    ...provenanceRows({
      filter: input.filter,
      sort: "Category, then question number.",
      asOf: formatCheckedAt(newest) ?? "Not available*",
      population: `${formatInt(input.rows.length)} of ${formatInt(input.total)} answers a competitor led.`,
    }),
    [...COMPETITOR_ANSWERS_HEADER],
    ...input.rows.map((row) => competitorAnswerCells(row, input.pagesBySim.get(row.id) ?? [])),
  ]);
}
