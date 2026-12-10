"use client";

import { useCallback, useMemo } from "react";
import { ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import { useAiExportScope } from "@/components/v3/live/ai-search/useAiExport";
import { PlanAction, PlanEvidence, PlanFigure, PlanStatus } from "@/components/v3/live/RoadmapPlanParts";
import { PlanNeedHelp } from "@/components/v3/live/need-help/PlanNeedHelp";
import { FixRowEstimate } from "@/components/v3/live/estimates/EstimateLineFigure";
import { useClientEstimates } from "@/components/v3/live/estimates/useClientEstimates";
import { useEstimatePeriodDays } from "@/components/v3/live/estimates/useEstimatePeriod";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { useBuyBoxCauseSplit } from "@/components/v3/live/useWithheldListings";
import { planWithAplus } from "@/lib/fender-canvas/action-items-aplus-row";
import { fixRowFigure, planWithBuyBoxCauses } from "@/lib/fender-canvas/action-items-buybox-rows";
import { rankReason } from "@/lib/fender-canvas/priority-rank";
import { phaseWindow } from "@/lib/fender-canvas/roadmap-dates";
import { PLAN_PHASES, phaseLabel, planFigure, type PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import type { SortInput } from "@/lib/fender-canvas/table-sort";

export const FIX_TABLE_ID = "action-items-fixes";

const COLUMNS: RetailColumn[] = [
  { id: "rank", name: "#", label: "#", width: 48, minWidth: 48, sort: "number" },
  { id: "action", name: "What to fix", label: "What to fix", width: 420, minWidth: 240, sort: "text" },
  { id: "finding", name: "Finding", label: "Finding", width: 220, minWidth: 170, sort: "number" },
  { id: "estimate", name: "Estimate", label: "Estimate", width: 116, minWidth: 104, sort: "number" },
  { id: "status", name: "Status", label: "Status", width: 120, minWidth: 104, sort: "text" },
  { id: "phase", name: "Phase", label: "Phase", width: 104, minWidth: 104, sort: "number" },
  { id: "evidence", name: "Evidence", label: "Evidence", width: 220, minWidth: 180, sort: "text" },
];

const WRAP = ["finding", "phase", "evidence"] as const;

/** The Finding column sorts by the one count's share of its own base, the figure it shows. */
function shareOf(item: PlanItem): number | null {
  if (item.count) return item.count.base > 0 ? item.count.affected / item.count.base : null;
  const match = /^([\d,]+) of ([\d,]+)/.exec(item.ratio ?? "");
  if (!match) return null;
  const denominator = Number(match[2]!.replace(/,/g, ""));
  return denominator > 0 ? Number(match[1]!.replace(/,/g, "")) / denominator : null;
}

const rowKey = (item: PlanItem) => item.id;

/** The rank tooltip: the rank reason, with a range-only estimate's monthly range after its mid. */
const rankTip = (item: PlanItem) => (item.inputs.monthlyRange ? rankReason(item.inputs, { withRange: true }) : item.reason);

/**
 * Every plan item in Action Items order (decision 21 f) on the shared table: each column sorts,
 * the toolbar searches and counts rows. Rows are not clickable; the evidence button opens the tab.
 */
export function ActionItemsFixTable({ plan: basePlan, today }: { plan: readonly PlanItem[]; today: Date }) {
  // The shared per-listing estimates (one read per page load); each row adds its line's listings.
  const estimates = useClientEstimates();
  // Buy Box withheld splits by its stored cause once the withheld listings are read.
  const split = useBuyBoxCauseSplit();
  // The Buy Box dollar counts the days in the date pill (R-07).
  const periodDays = useEstimatePeriodDays();
  // A+ content gets its own row once the estimates show weak or missing A+ (line 7).
  const plan = useMemo(() => {
    const est = estimates.phase === "ready" ? estimates.estimates : null;
    return planWithBuyBoxCauses(planWithAplus(basePlan, est), split, est);
  }, [basePlan, estimates, split]);
  const sortValue = useCallback((item: PlanItem, columnId: string): SortInput => {
    if (columnId === "rank") return item.rank;
    if (columnId === "action") return `${item.kind === "finding" || !item.fact ? "" : `${item.fact} `}${item.action}`;
    if (columnId === "finding") return shareOf(item);
    if (columnId === "estimate") {
      if (item.slice?.range) return item.slice.range.mid;
      const figure = estimates.phase === "ready" ? fixRowFigure(item.id, estimates.estimates, split, periodDays) : null;
      return figure?.range ? figure.range.mid : null;
    }
    if (columnId === "status") return item.statusLabel;
    if (columnId === "phase") {
      const index = PLAN_PHASES.findIndex((phase) => phase.id === item.phase);
      return index >= 0 ? index : PLAN_PHASES.length;
    }
    if (columnId === "evidence") return item.open.tab;
    return null;
  }, [estimates, periodDays, split]);
  const sorted = useClientTableSort(plan, COLUMNS, sortValue, rowKey);
  // The date pill and engine switch, so the download reads the window the screen reads.
  const exportScope = useAiExportScope() ?? undefined;

  return (
    <ResizableTable
      tableId={FIX_TABLE_ID}
      columns={COLUMNS}
      fillColumnId="action"
      wrapColumnIds={WRAP}
      sort={sorted.sort}
      onSort={sorted.onSort}
      tableClassName="table-no-row-hover"
      exportScope={exportScope}
    >
      <tbody data-fix-table="">
        {sorted.rows.map((item) => (
          <tr key={item.id} data-fix-row={item.id} data-fix-kind={item.kind}>
            <td className="money" data-fix-rank="" data-fix-reason={item.reason} data-fix-title={item.title}>
              {/* Why the item ranks here: its rank inputs in one line (central ranking, 23 Nov 2026). */}
              <span
                className="ifai-term"
                data-ifai-tooltip-title={`Rank ${item.rank}`}
                data-ifai-tooltip-desc={rankTip(item)}
                tabIndex={0}
                aria-label={`Rank ${item.rank}: ${rankTip(item)}`}
              >
                {item.rank}
              </span>
            </td>
            <td>
              <PlanAction item={item} />
            </td>
            <td data-fix-finding="">
              <div className="plan-cell-label">{planFigure(item).label}</div>
              {item.siteType ? <div className="plan-cell-sub">{item.siteType}</div> : null}
              <PlanFigure item={item} />
            </td>
            <td data-fix-estimate-cell="">
              <FixRowEstimate itemId={item.id} read={estimates} split={split} slice={item.slice ?? null} />
            </td>
            <td>
              <PlanStatus item={item} />
              <div className="fix-need-help">
                <PlanNeedHelp item={item} />
              </div>
            </td>
            <td className="plan-cell-sub" data-fix-phase="">
              {phaseLabel(item.phase)}
              {item.phase ? <div data-fix-phase-dates="">{phaseWindow(item.phase, today).label}</div> : null}
            </td>
            <td>
              <PlanEvidence item={item} />
            </td>
          </tr>
        ))}
      </tbody>
    </ResizableTable>
  );
}
