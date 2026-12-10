"use client";

import { useState } from "react";
import { useAiHistoryOptional } from "@/components/v3/live/ai-search/AiHistoryContext";
import { useEngineGroupChoice } from "@/components/v3/live/ai-search/engine-group-store";
import { useApiEngineLoad } from "@/components/v3/live/ai-search/useApiEngineLoad";
import { DOWNLOAD_FAILED } from "@/components/v3/live/TableToolbar";
import type { CitationEvidence } from "@/lib/ai-search/citations";
import { engineSwitchState } from "@/lib/ai-search/engine-group-read";
import type { AiCallRow } from "@/lib/ai-search/types";
import { selectionFilterLabel } from "@/lib/ai-search/selection";
import { COMPETITOR_ANSWERS_EXPORT_TABLE, competitorAnswersCsv } from "@/lib/export/competitor-answers-csv";
import { exportFileName } from "@/lib/export/tables";
import { formatInt } from "@/lib/fender-canvas/format";

/** Saves text as a CSV file in the browser. */
function saveCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * N of M answers and Download CSV above the competitor-led answers. The file holds every answer in
 * the current filter (N), not only the rows drawn, from the answers already loaded for the list.
 */
export function CompetitorAnswersToolbar({
  rows,
  total,
  brand,
  pagesBySim,
}: {
  rows: readonly AiCallRow[];
  total: number;
  brand: string;
  pagesBySim: ReadonlyMap<string, readonly CitationEvidence[]>;
}) {
  const history = useAiHistoryOptional();
  const [engines] = useEngineGroupChoice();
  const enginesReady = engineSwitchState(useApiEngineLoad(), engines).kind === "ready";
  const [message, setMessage] = useState<string | null>(null);

  const onDownload = () => {
    setMessage(null);
    try {
      const base = history
        ? selectionFilterLabel({ pillLabel: history.controlLabel, engines, enginesReady })
        : "Current selection";
      saveCsv(
        competitorAnswersCsv({
          rows,
          total,
          pagesBySim,
          filter: brand ? `${base}. Rival: ${brand}.` : `${base}. All rivals.`,
        }),
        exportFileName(COMPETITOR_ANSWERS_EXPORT_TABLE),
      );
    } catch {
      setMessage(DOWNLOAD_FAILED);
    }
  };

  return (
    <div className="table-toolbar" data-table-toolbar={COMPETITOR_ANSWERS_EXPORT_TABLE}>
      <span className="table-toolbar-count" data-table-search-count={rows.length}>
        {formatInt(rows.length)} of {formatInt(total)} answers
      </span>
      <button
        type="button"
        className="table-download-btn"
        data-table-download={COMPETITOR_ANSWERS_EXPORT_TABLE}
        disabled={rows.length === 0}
        onClick={onDownload}
      >
        Download CSV
      </button>
      {message ? (
        <span className="table-toolbar-error" role="status" data-table-download-error="">
          {message}
        </span>
      ) : null}
    </div>
  );
}
