"use client";

import { useMemo } from "react";
import { clientColumn, ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { useAiExportScope } from "@/components/v3/live/ai-search/useAiExport";
import { COPY, MARK_STATUS } from "@/components/v3/live/head-to-head/copy";
import { LEAD_STATUS_LABELS } from "@/lib/ai-search/category-on-track";
import { categoryLabel, engineLabel } from "@/lib/ai-search/run-metrics";
import type { AiCallRow } from "@/lib/ai-search/types";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import {
  answeredOf,
  engineRows,
  matchupStatus,
  resolvedOf,
  shareText,
  tallyCalls,
  type EngineRow,
  type MatchupQuestion,
  type MatchupTally,
} from "@/lib/head-to-head/matchups";

const STATUS_ORDER = { behind: 0, tied: 1, on_track: 2 } as const;

function shareSort(n: number, t: MatchupTally): SortInput {
  const of = resolvedOf(t);
  return of > 0 ? n / of : null;
}

function tallyColumns(brand: string, rival: string): RetailColumn[] {
  return [
    clientColumn("brand", brand, "number", 120, 90),
    clientColumn("rival", rival, "number", 120, 90),
    clientColumn("another", COPY.another, "number", 110, 80),
    clientColumn("noPick", COPY.noPick, "number", 110, 80),
    clientColumn("answers", COPY.answers, "number", 90, 70),
  ];
}

function tallySort(t: MatchupTally, columnId: string): SortInput {
  if (columnId === "brand") return shareSort(t.brand, t);
  if (columnId === "rival") return shareSort(t.rival, t);
  if (columnId === "another") return shareSort(t.another, t);
  if (columnId === "noPick") return answeredOf(t) > 0 ? t.noPick / answeredOf(t) : null;
  if (columnId === "answers") return answeredOf(t);
  return null;
}

function TallyCells({ t }: { t: MatchupTally }) {
  const of = resolvedOf(t);
  return (
    <>
      <td>{shareText(t.brand, of)}</td>
      <td>{shareText(t.rival, of)}</td>
      <td>{shareText(t.another, of)}</td>
      <td>
        {t.noPick.toLocaleString("en-US")} of {answeredOf(t).toLocaleString("en-US")}
      </td>
      <td>{answeredOf(t).toLocaleString("en-US")}</td>
    </>
  );
}

function StatusCell({ t }: { t: MatchupTally }) {
  const status = matchupStatus(t);
  return <td>{status ? <StatusMark status={MARK_STATUS[status]} word={LEAD_STATUS_LABELS[status]} /> : null}</td>;
}

type QuestionRow = MatchupQuestion & { tally: MatchupTally };

/** One row per head-to-head question naming the rival; the rival's best share first. */
export function MatchupQuestionsTable({
  calls,
  questions,
  rivalKey,
  brand,
  rival,
}: {
  calls: readonly AiCallRow[];
  questions: readonly MatchupQuestion[];
  rivalKey: string;
  brand: string;
  rival: string;
}) {
  const rows = useMemo<QuestionRow[]>(
    () =>
      questions
        .filter((q) => q.rivals.some((r) => r.key === rivalKey))
        .map((q) => ({ ...q, tally: tallyCalls(calls.filter((row) => row.prompt_key === q.key), rivalKey) }))
        .filter((q) => answeredOf(q.tally) > 0)
        .sort((a, b) => ((shareSort(b.tally.rival, b.tally) as number) ?? 0) - ((shareSort(a.tally.rival, a.tally) as number) ?? 0)),
    [calls, questions, rivalKey],
  );
  const columns = useMemo<RetailColumn[]>(
    () => [
      clientColumn("question", COPY.question, "text", 300, 180),
      clientColumn("category", COPY.category, "text", 110, 80),
      ...tallyColumns(brand, rival),
      clientColumn("status", COPY.status, "text", 100, 80),
    ],
    [brand, rival],
  );
  const value = useMemo(
    () => (row: QuestionRow, id: string): SortInput => {
      if (id === "question") return row.text;
      if (id === "category") return categoryLabel(row.category);
      if (id === "status") {
        const status = matchupStatus(row.tally);
        return status ? STATUS_ORDER[status] : null;
      }
      return tallySort(row.tally, id);
    },
    [],
  );
  const sorted = useClientTableSort(rows, columns, value, (row) => row.key);
  const exportScope = useAiExportScope({ rival: rivalKey });
  if (rows.length === 0) return <p className="h2h-empty">{COPY.noEngineAnswers}</p>;
  return (
    <ResizableTable
      tableId="head-to-head-questions"
      columns={columns}
      fillColumnId="question"
      wrapColumnIds={["question"]}
      exportScope={exportScope}
      maxHeight={360}
      sort={sorted.sort}
      onSort={sorted.onSort}
    >
      <tbody>
        {sorted.rows.map((row) => (
          <tr key={row.key} data-h2h-question={row.key}>
            <td>{row.text}</td>
            <td>{categoryLabel(row.category)}</td>
            <TallyCells t={row.tally} />
            <StatusCell t={row.tally} />
          </tr>
        ))}
      </tbody>
    </ResizableTable>
  );
}

/** One row per engine with an answer, live web engines first, then model memory (decision 228). */
export function MatchupEngineTable({
  calls,
  rivalKey,
  brand,
  rival,
}: {
  calls: readonly AiCallRow[];
  rivalKey: string;
  brand: string;
  rival: string;
}) {
  const rows = useMemo(() => engineRows(calls, rivalKey), [calls, rivalKey]);
  const columns = useMemo<RetailColumn[]>(
    () => [
      clientColumn("engine", COPY.engine, "text", 130, 100),
      clientColumn("group", "Group", "text", 120, 90),
      ...tallyColumns(brand, rival),
    ],
    [brand, rival],
  );
  const value = useMemo(
    () => (row: EngineRow, id: string): SortInput => {
      if (id === "engine") return engineLabel(row.key);
      if (id === "group") return row.group === "search" ? COPY.liveWebGroup : COPY.memoryGroup;
      return tallySort(row.tally, id);
    },
    [],
  );
  const sorted = useClientTableSort(rows, columns, value, (row) => row.key);
  const exportScope = useAiExportScope({ rival: rivalKey });
  if (rows.length === 0) return <p className="h2h-empty">{COPY.noEngineAnswers}</p>;
  return (
    <ResizableTable
      tableId="head-to-head-engines"
      columns={columns}
      fillColumnId="engine"
      exportScope={exportScope}
      maxHeight={360}
      sort={sorted.sort}
      onSort={sorted.onSort}
    >
      <tbody>
        {sorted.rows.map((row) => (
          <tr key={row.key} data-h2h-engine={row.key}>
            <td>{engineLabel(row.key)}</td>
            <td>{row.group === "search" ? COPY.liveWebGroup : COPY.memoryGroup}</td>
            <TallyCells t={row.tally} />
          </tr>
        ))}
      </tbody>
    </ResizableTable>
  );
}
