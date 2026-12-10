"use client";

import { winVerb } from "@/lib/ai-search/answer-readings";

import { useMemo, useState } from "react";
import { HeroBand } from "@/components/v3/live/HeroBand";
import { clientColumn, ResizableTable } from "@/components/v3/live/ResizableTable";
import { useRowLimit } from "@/components/v3/live/TableRowLimit";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { useAiHistoryOptional } from "@/components/v3/live/ai-search/AiHistoryContext";
import { AiReadGate, EmptyRows, mutedText } from "@/components/v3/live/ai-search/AiReadGate";
import { EngineGroupScope } from "@/components/v3/live/ai-search/EngineGroupScope";
import { AiTerm } from "@/components/v3/live/ai-search/AiTerm";
import { CompetitorAnswersToolbar } from "@/components/v3/live/ai-search/CompetitorAnswersToolbar";
import { CompetitorWinsBars, CompetitorWinsHero } from "@/components/v3/live/ai-search/CompetitorWinsHero";
import { CompetitorsSpokeDescription } from "@/components/v3/live/ai-search/CompetitorsSpokeDescription";
import { EvidenceLink } from "@/components/v3/live/ai-search/EvidenceLink";
import { WhyNotFender } from "@/components/v3/live/ai-search/WhyNotFender";
import { useAiExportScope } from "@/components/v3/live/ai-search/useAiExport";
import { useEvidenceFocus } from "@/components/v3/live/ai-search/useEvidenceFocus";
import { AI_TABS } from "@/lib/ai-search/canvas-surfaces";
import { citationEvidence, type CitationEvidence } from "@/lib/ai-search/citations";
import { competitorTallies, isUnbrandedDiscovery, type CompetitorTally } from "@/lib/ai-search/competitors";
import {
  competitorCategoryLine,
  competitorEngineLine,
  competitorLeadsCell,
} from "@/lib/ai-search/radar-tables";
import { callOutcome, categoryLabel, cleanPrompt, engineLabel, modelLabel } from "@/lib/ai-search/run-metrics";
import { summarizeRun } from "@/lib/ai-search/summary";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import type { AiCallRow, AiSearchSnapshot } from "@/lib/ai-search/types";
import { isWindowHistoryKind } from "@/lib/ai-search/window-display";
import { leadBrand } from "@/lib/brand-copy";
import { sameBrand } from "@/lib/ai-search/brand-fold";

const COLUMNS = [
  clientColumn("competitor", "Competitor", "text", 160, 110),
  clientColumn("leads", "Leads", "number", 140, 100),
  clientColumn("categories", "Categories", "text", 280, 140),
  clientColumn("engines", "Engines", "text", 240, 120),
];

/** Categories takes the panel's spare width; both long lists wrap so the table never scrolls sideways. */
const FILL_COLUMN = "categories";
const WRAP_COLUMNS = ["engines"];

function tallySortValue(row: CompetitorTally, columnId: string): SortInput {
  if (columnId === "competitor") return row.brand;
  if (columnId === "leads") return row.wins;
  if (columnId === "categories") return competitorCategoryLine(row) || null;
  return competitorEngineLine(row) || null;
}

const tallyKey = (row: CompetitorTally) => row.brand;

const NO_PAGES: CitationEvidence[] = [];

/** Each answer's cited pages, read once, so a row does not search every citation. */
function pagesByAnswer(rows: readonly CitationEvidence[]): Map<string, CitationEvidence[]> {
  const out = new Map<string, CitationEvidence[]>();
  for (const row of rows) {
    const list = out.get(row.simulationId);
    if (list) list.push(row);
    else out.set(row.simulationId, [row]);
  }
  return out;
}

/**
 * Every answer a competitor led, drawn 25 at a time with Show more and Show all (decision 20.4), so
 * the tab does not draw thousands of answers on load. Each row reads on one line: the question, where
 * it ran, and the plain sentence; the cited pages and stored answer open below it.
 */
function CompetitorAnswers({ rows, pagesBySim }: { rows: AiCallRow[]; pagesBySim: Map<string, CitationEvidence[]> }) {
  const keys = useMemo(() => rows.map((row) => row.id), [rows]);
  const { shown, footer } = useRowLimit(keys);
  return (
    <>
      {rows.slice(0, shown).map((row) => (
        <div key={row.id} className="action-card ai-competitor-answer" data-sim-id={row.sim_id} style={{ marginTop: 6 }}>
          <WhyNotFender
            row={row}
            pages={pagesBySim.get(row.id) ?? NO_PAGES}
            lead={
              <>
                <EvidenceLink focus={{ field: "sim", value: row.id }} tab={AI_TABS.simulations}>
                  {cleanPrompt(row.prompt)}
                </EvidenceLink>{" "}
                <span className="ai-competitor-answer-meta">
                  {categoryLabel(row.category)} · {engineLabel(row.engine)} · {modelLabel(row.model)}
                </span>{" "}
              </>
            }
          />
        </div>
      ))}
      {footer}
    </>
  );
}

function Wins({ snapshot }: { snapshot: AiSearchSnapshot }) {
  const history = useAiHistoryOptional();
  const windowed = isWindowHistoryKind(history?.mode.kind);
  const focus = useEvidenceFocus();
  const [brand, setBrand] = useState(focus?.field === "competitor" ? focus.value : "");

  const [appliedFocus, setAppliedFocus] = useState(focus);
  if (focus !== appliedFocus) {
    setAppliedFocus(focus);
    if (focus?.field === "competitor") setBrand(focus.value);
    if (focus?.field === "outcome" && focus.value === "competitor_win") setBrand("");
  }

  const tallies = competitorTallies(snapshot.calls);
  const sorted = useClientTableSort(tallies, COLUMNS, tallySortValue, tallyKey);
  const exportScope = useAiExportScope();
  const losses = useMemo(
    () =>
      snapshot.calls
        .filter((row) => isUnbrandedDiscovery(row) && callOutcome(row) === "competitor_win")
        .sort((a, b) => (a.category ?? "").localeCompare(b.category ?? "") || a.sim_id - b.sim_id),
    [snapshot.calls],
  );
  const pagesBySim = useMemo(
    () => pagesByAnswer(citationEvidence(snapshot.calls, snapshot.citations, "commercial").rows),
    [snapshot],
  );
  const shown = brand ? losses.filter((row) => sameBrand(row.primary_brand, brand)) : losses;
  const emptyUnit = windowed ? "selection" : "run";
  const competitorWins = summarizeRun(snapshot).competitorWins;

  return (
    <>
      <CompetitorWinsBars snapshot={snapshot} />

      {competitorWins === 0 ? (
        <div className="content-box" style={{ marginTop: 12 }}>
          <EmptyRows>
            No competitor was {winVerb()} in a resolved <AiTerm term="Unbranded Discovery">Unbranded Discovery</AiTerm>{" "}
            answer in this {emptyUnit}.
          </EmptyRows>
        </div>
      ) : (
        <>
          <div className="content-box ai-competitor-tallies" style={{ marginTop: 12 }}>
            <div className="content-box-title">Competitors named more than {leadBrand()}</div>
            <ResizableTable
              tableId="competitor-wins"
              columns={COLUMNS}
              fillColumnId={FILL_COLUMN}
              wrapColumnIds={WRAP_COLUMNS}
              exportScope={exportScope}
              freezeHeader
              maxHeight={520}
              sort={sorted.sort}
              onSort={sorted.onSort}
            >
              <tbody>
                {sorted.rows.map((t) => (
                  <tr key={t.brand} data-competitor={t.brand}>
                    <td>
                      <button
                        type="button"
                        className={`segmented-btn${brand === t.brand ? " active" : ""}`}
                        aria-pressed={brand === t.brand}
                        onClick={() => setBrand(brand === t.brand ? "" : t.brand)}
                      >
                        {t.brand}
                      </button>
                    </td>
                    <td>{competitorLeadsCell(t)}</td>
                    <td>{competitorCategoryLine(t)}</td>
                    <td>{competitorEngineLine(t)}</td>
                  </tr>
                ))}
              </tbody>
            </ResizableTable>
            <p style={mutedText}>
              Each lead is a win of that many resolved <AiTerm term="Unbranded Discovery">Unbranded Discovery</AiTerm>{" "}
              answers. Branded Consideration is not in this rate.
            </p>
          </div>

          <div className="content-box ai-competitor-answers" style={{ marginTop: 12 }}>
            <div className="content-box-title">
              <span>{brand ? `Answers where ${brand} led` : "Every answer a competitor led"}</span>
            </div>
            <CompetitorAnswersToolbar rows={shown} total={losses.length} brand={brand} pagesBySim={pagesBySim} />
            <CompetitorAnswers rows={shown} pagesBySim={pagesBySim} />
          </div>
        </>
      )}
    </>
  );
}

/**
 * The hero and the tab's opening sentence share one band under the Engines switch (X-36), so the
 * hero row has no blank half. The sentence leaves the panel header on this tab (engine-group.css).
 * Both read the selection narrowed by the switch, each once.
 */
export function CompetitorWinsPanel() {
  return (
    <div className="ai-competitor-wins-tab" data-ai-competitor-wins-tab="">
      <EngineGroupScope
        lead={
          <HeroBand
            heroes={<CompetitorWinsHero />}
            notes={<CompetitorsSpokeDescription />}
            bandAttrs={{ "data-ai-competitor-wins-band": "" }}
          />
        }
      >
        <AiReadGate>{(snapshot) => <Wins snapshot={snapshot} />}</AiReadGate>
      </EngineGroupScope>
    </div>
  );
}
