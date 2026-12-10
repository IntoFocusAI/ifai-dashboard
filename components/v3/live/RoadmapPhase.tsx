"use client";

import { LoadingMark } from "@/components/v3/live/LoadingMark";
import { PlanAction, PlanEvidence, PlanFigure, PlanSetAside, PlanStatus } from "@/components/v3/live/RoadmapPlanParts";
import { PlanNeedHelp } from "@/components/v3/live/need-help/PlanNeedHelp";
import type { CheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { planFigure, type PlanItem, type PLAN_PHASES } from "@/lib/fender-canvas/roadmap-plan";

type Phase = (typeof PLAN_PHASES)[number];

/** One plan action: what it is, its figure and status, the fact and the action, its evidence, Set aside, and Need help? (N-07). */
function RoadmapItem({ item, setAside }: { item: PlanItem; setAside: CheckSetAsides | null }) {
  return (
    <li className="roadmap-item" data-roadmap-item={item.id} data-roadmap-kind={item.kind}>
      <div className="roadmap-item-head">
        <span className="roadmap-item-label" data-roadmap-item-label="">
          {item.rank}. {planFigure(item).label}
        </span>
        <PlanFigure item={item} />
      </div>
      {item.siteType ? <div className="plan-cell-sub">{item.siteType}</div> : null}
      <PlanAction item={item} />
      <div className="roadmap-item-foot">
        <PlanStatus item={item} />
        <PlanEvidence item={item} />
        {setAside ? <PlanSetAside item={item} ctl={setAside} /> : null}
        <PlanNeedHelp item={item} />
      </div>
    </li>
  );
}

/**
 * One of the three dated phases (21g), dated from today (rolling 90 days), with an explicit
 * line when it holds no action.
 */
export function RoadmapPhase({
  phase,
  dates,
  items,
  pending,
  setAside = null,
}: {
  phase: Phase;
  dates: string;
  items: PlanItem[];
  pending: boolean;
  /** S-05: the shared set-aside record; null while the plan loads. */
  setAside?: CheckSetAsides | null;
}) {
  return (
    <section className="content-box roadmap-phase" data-roadmap-phase={phase.id} aria-label={`${phase.label}, ${dates}`}>
      <div className="roadmap-phase-title">
        <span className="roadmap-phase-days">{phase.label}</span>
        <span className="roadmap-phase-dates" data-roadmap-phase-dates="">
          {dates}
        </span>
        <span className="roadmap-phase-focus">{phase.focus}</span>
      </div>
      {items.length ? (
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {items.map((item) => (
            <RoadmapItem key={item.id} item={item} setAside={setAside} />
          ))}
        </ol>
      ) : (
        <p className="plan-note" data-roadmap-phase-empty="">
          {pending ? <LoadingMark label="Loading the actions for this phase" /> : "No action in this phase in this reading."}
        </p>
      )}
    </section>
  );
}
