"use client";

import { useMemo } from "react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { useAiHistoryOptional } from "@/components/v3/live/ai-search/AiHistoryContext";
import { utcDay } from "@/lib/ai-search/history-eligibility";
import { windowQuestionSetChange, type QuestionSetKind } from "@/lib/ai-search/history-trends";
import { aiSearchStale, aiWindowPartial, questionSetMixed, selectionEndsOnPublishedRun } from "@/lib/ai-search/stale";
import { PARTIAL_MARK, PARTIAL_TITLE, partialFigureTip, type PartialFigure } from "@/lib/fender-canvas/canvas-reads";
import { readOf } from "@/components/v3/live/ai-search/UnreadMark";
import { UNREAD_TIP_TITLE, unreadTip } from "@/lib/ai-search/answer-readings";
import type { OutcomeTally } from "@/lib/ai-search/run-metrics";

/**
 * The asterisk reading for the AI rates on screen (X-25): stale when the published run is older
 * than its check schedule allows and the selection ends on it; mixed when the date-pill window
 * holds runs from before and after a question-set change. `questions` names the questions the
 * figure counts: a shopping rate (the default) is not marked for a fact-check swap, and a
 * fact-check figure is marked only for its own question changes. `null` is a count, not a rate,
 * such as catalog products checked: only a stale run marks it. Null for the labeled sample copy.
 */
export function useAiStale(questions: QuestionSetKind | null = "commercial"): PartialFigure | null {
  const history = useAiHistoryOptional();
  const current = history?.current ?? null;
  const run = current?.phase === "ready" ? current.snapshot.run : null;
  const mode = history?.mode ?? null;
  const source = history?.source ?? null;
  const trend = history?.trend ?? null;
  const windowed = mode != null && mode.kind !== "run" && mode.kind !== "legacy";
  const changedOn = useMemo(
    () => (windowed && questions && trend?.phase === "ready" ? windowQuestionSetChange(trend.snapshots, questions) : null),
    [questions, trend, windowed],
  );
  return useMemo(() => {
    if (!run || !mode || source !== "live") return null;
    const day = utcDay(run.published_at ?? run.completed_at);
    const stale = selectionEndsOnPublishedRun(mode, run.audit_run_id, day) ? aiSearchStale(run) : null;
    return aiWindowPartial(stale, questionSetMixed(changedOn));
  }, [changedOn, mode, run, source]);
}

/**
 * The asterisk beside a lead figure that is stale or mixes question sets. With `unread` (FDD A-12,
 * 9 Dec 2026) it also marks a figure whose selection holds answers not read yet: one asterisk, and
 * its tooltip adds "N of M answers read".
 */
export function AiStaleMark({
  questions = "commercial",
  unread,
}: { questions?: QuestionSetKind | null; unread?: Pick<OutcomeTally, "answered" | "unread"> } = {}) {
  const stale = useAiStale(questions);
  const left = unread ? readOf(unread) : null;
  const unreadLine = left && left.unread > 0 ? unreadTip(left.read, left.unread) : null;
  if (!stale && !unreadLine) return null;
  const title = stale ? PARTIAL_TITLE[stale.reason] : UNREAD_TIP_TITLE;
  const desc = [stale ? partialFigureTip(stale) : null, unreadLine].filter(Boolean).join("\n");
  return (
    <span
      {...figureTipAttrs(title, desc, "ai-stale")}
      className="ifai-term partial-figure-mark"
      data-ai-stale=""
      data-ai-unread={left?.unread || undefined}
    >
      {PARTIAL_MARK}
    </span>
  );
}
