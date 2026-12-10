"use client";

import "@/components/v3/live/roadmap-plan.css";
import "@/components/v3/live/progress/roadmap-progress.css";
import { useMemo, useState } from "react";
import { FigureTip, figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { useRoadmapPlan } from "@/components/v3/live/RoadmapPlanData";
import { ROADMAP_SET_ASIDE_NAME } from "@/components/v3/live/RoadmapFindingsPanel";
import { useCheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { ProgressChart } from "@/components/v3/live/progress/ProgressChart";
import { ProgressDoneList } from "@/components/v3/live/progress/ProgressDoneList";
import { TrailButton } from "@/components/v3/live/progress/TrailButton";
import {
  ANALYST_ESTIMATE_MONTH_TIP,
  ANALYST_ESTIMATE_TITLE,
  ANALYST_ESTIMATE_WORD,
  CHART_TITLE,
  PROGRESS_NOTE,
  READ_ERROR_TITLE,
  STILL_OPEN_ERROR_TIP,
  STILL_OPEN_LABEL,
  WON_BACK_LABEL,
  monthFigure,
  monthText,
  readErrorTip,
  stillOpenFigureTip,
  wonBackTip,
} from "@/components/v3/live/progress/progress-copy";
import { roadmapSetAsideKey } from "@/lib/export/roadmap-csv";
import type { EstimateResult } from "@/lib/estimates/types";
import { FIX_ROW_LINES } from "@/lib/fender-canvas/action-items-fix-list";
import { BRIEFING_LOADING } from "@/lib/fender-canvas/briefing-retail-lead";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import type { RetailCanvasRead } from "@/lib/fender-canvas/portfolio-retail-display";
import type { PlanPhase } from "@/lib/fender-canvas/roadmap-plan";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import { closedLines, cumulativeSeries, progressEntries, stillOpen, wonBack, type ProgressSum } from "@/lib/roadmap/progress";
import { useDoneProgress } from "@/lib/roadmap/progress-read";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";

type Figure =
  | { phase: "loading" }
  | { phase: "error"; message: string; tip?: string }
  | { phase: "ready"; sum: ProgressSum; tip: string; trail?: EstimateResult };

/** One hero figure: the monthly sum, its label, and the visible "analyst estimate" word. */
function Hero({ figure, label, testId }: { figure: Figure; label: string; testId: string }) {
  return (
    <div className="progress-hero-figure" data-progress-hero={testId}>
      <span className="roadmap-lead-figure" data-progress-figure={figure.phase === "ready" ? figure.sum.mid : undefined}>
        {figure.phase === "loading" ? (
          <PendingFigure value={BRIEFING_LOADING} />
        ) : figure.phase === "error" ? (
          <FigureTip title={READ_ERROR_TITLE} desc={figure.tip ?? readErrorTip(figure.message)} testId={`${testId}-error`}>
            {READ_NOT_AVAILABLE}
          </FigureTip>
        ) : figure.trail ? (
          <span {...figureTipAttrs(label, figure.tip, testId)} className="progress-figure-tip">
            <TrailButton result={figure.trail} testId={testId}>
              {monthFigure(figure.sum, figure.trail)}
            </TrailButton>
          </span>
        ) : (
          <FigureTip title={label} desc={figure.tip} testId={testId}>
            {monthText(figure.sum)}
          </FigureTip>
        )}
      </span>
      <span className="roadmap-lead-label">{label}</span>
      <span {...figureTipAttrs(ANALYST_ESTIMATE_TITLE, ANALYST_ESTIMATE_MONTH_TIP, `${testId}-label`)} className="ifai-term progress-estimate-word">
        {ANALYST_ESTIMATE_WORD}
      </span>
    </div>
  );
}

/**
 * Roadmap · Progress (S-03): the work completed, the analyst estimate each Done item carried when it
 * was marked Done (decision 194), what is still open on the plan, and won back over time. Before the
 * first real Done it reads $0 won back, an empty list and the chart's empty axis (Brian Magazu).
 */
export function RoadmapProgressPanel({ read, bundle }: { read: RetailCanvasRead; bundle: CanvasBundle | null }) {
  const { plan: ranked, sources } = useRoadmapPlan(read, bundle);
  const ctl = useCheckSetAsides(SET_ASIDE_CHECKS.commandCenterQueue, ROADMAP_SET_ASIDE_NAME);
  const done = useDoneProgress();
  const [today] = useState(() => new Date());
  const planPending = sources.phase === "loading" || (ctl.enabled && !ctl.loaded);

  const phaseByKey = useMemo(() => {
    const map = new Map<string, PlanPhase>();
    for (const item of ranked) if (item.phase) map.set(roadmapSetAsideKey(item), item.phase);
    return map;
  }, [ranked]);
  const entries = useMemo(
    () =>
      done.phase === "ready"
        ? progressEntries(done.records, done.snapshots, (record) =>
            record.check_key === SET_ASIDE_CHECKS.commandCenterQueue ? (phaseByKey.get(record.entity_key) ?? null) : null,
          )
        : [],
    [done, phaseByKey],
  );
  const estimates = bundle?.estimates;
  const closed = useMemo(
    () => closedLines(FIX_ROW_LINES, (itemId) => ctl.active.has(roadmapSetAsideKey({ id: itemId }))),
    [ctl.active],
  );
  const open = useMemo(
    () => (estimates?.phase === "ready" ? stillOpen(estimates.estimates.phase1, estimates.estimates.catalog, closed, estimates.estimates.dataAsOf) : null),
    [closed, estimates],
  );
  const won = useMemo(() => wonBack(entries), [entries]);

  const wonFigure: Figure =
    done.phase === "loading" || (done.phase === "ready" && planPending)
      ? { phase: "loading" }
      : done.phase === "error"
        ? done
        : { phase: "ready", sum: won, tip: wonBackTip(won) };
  const still: Figure =
    planPending || !estimates || estimates.phase === "loading"
      ? { phase: "loading" }
      : estimates.phase === "error" || !open
        ? { phase: "error", message: estimates.phase === "error" ? estimates.message : "no Phase 1 figure", tip: STILL_OPEN_ERROR_TIP }
        : { phase: "ready", sum: open.sum, tip: stillOpenFigureTip(open.sum, open.result), trail: open.result };
  const settled = wonFigure.phase !== "loading";

  return (
    <div data-roadmap-progress="" data-progress-done={done.phase === "ready" ? entries.length : undefined}>
      <div className="content-box progress-hero">
        <Hero figure={wonFigure} label={WON_BACK_LABEL} testId="progress-won-back" />
        <Hero figure={still} label={STILL_OPEN_LABEL} testId="progress-still-open" />
        <p className="progress-note" data-progress-note="">
          {PROGRESS_NOTE}
        </p>
      </div>
      <div className="progress-body">
        <section className="content-box progress-chart-box">
          <h3 className="progress-box-title">{CHART_TITLE}</h3>
          {settled ? <ProgressChart points={cumulativeSeries(entries, today, undefined, won.added)} /> : <PendingFigure value={BRIEFING_LOADING} />}
        </section>
        {settled ? <ProgressDoneList entries={entries} added={won.added} /> : null}
      </div>
    </div>
  );
}
