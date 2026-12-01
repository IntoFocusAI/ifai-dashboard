"use client";

import "@/components/v3/live/roadmap-plan.css";
import "@/components/v3/live/resizable-table.css";
import { useEffect, useRef, useState } from "react";
import { DefinedCopy } from "@/components/v3/live/DefinedTerm";
import { figureTipAttrs, PartialFigureMark } from "@/components/v3/live/FigureTip";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import type { CheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { DOWNLOAD_FAILED } from "@/components/v3/live/TableToolbar";
import { ExternalLink } from "@/components/v3/live/ai-search/ExternalLink";
import { formatEvidence, setEvidenceFocus, type EvidenceFocus } from "@/lib/ai-search/evidence-focus";
import { engineLabel } from "@/lib/ai-search/run-metrics";
import { brandName } from "@/lib/brand-copy";
import { activeClient, activeClientKey, clientStorageKey, defaultClientKey } from "@/lib/client/active-client";
import { loadDashboardAsOf } from "@/lib/export/as-of";
import { ROADMAP_EXPORT_TABLE, ownersFromStore, roadmapCsv, roadmapSetAsideKey, type RoadmapOwners } from "@/lib/export/roadmap-csv";
import { exportFileName } from "@/lib/export/tables";
import { landOnPlanItem } from "@/lib/fender-canvas/plan-landing";
import { staffFocus } from "@/lib/fender-canvas/roadmap-focus";
import { SetAsideForm } from "@/lib/set-aside/SetAsideForm";
import { dataStatusColor, dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { BRIEFING_LOADING } from "@/lib/fender-canvas/briefing-retail-lead";
import { targetAnswers } from "@/lib/fender-canvas/roadmap-actuation";
import { planFigure, type PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import { PendingFigure } from "@/components/v3/live/PendingFigure";

/** Cited pages listed under a source action (21e). */
const PAGE_LIMIT = 10;

/** The figure in its status color for a finding, plain for an action, then N of M. */
export function PlanFigure({ item }: { item: PlanItem }) {
  // The one count (priority-rank.ts), so the figure shows the N the rank reason shows.
  const { percent, ratio } = planFigure(item);
  const status = ratio ? dataStatusFromNode(item.tone) : null;
  return (
    <span>
      <span
        className="plan-cell-figure"
        data-fix-percent=""
        style={{
          whiteSpace: "nowrap",
          color: status ? dataStatusColor(status) : ratio ? "var(--text-main)" : "var(--text-muted)",
        }}
      >
        <PartialFigureMark partial={item.partial} testId={`plan-${item.id}`}>
          {item.loading ? <PendingFigure value={BRIEFING_LOADING} /> : percent}
        </PartialFigureMark>
      </span>
      {ratio ? (
        <span
          {...(item.tip ? figureTipAttrs(item.label, item.tip, `plan-latest-${item.id}`) : {})}
          className={item.tip ? "plan-cell-ratio ifai-term" : "plan-cell-ratio"}
          data-fix-ratio=""
          data-fix-latest={item.tip ?? undefined}
        >
          {ratio}
        </span>
      ) : null}
    </span>
  );
}

/** StatusMark with the fix list's word for a graded finding; the plain word otherwise. */
export function PlanStatus({ item }: { item: PlanItem }) {
  const status = item.ratio && !item.loading ? dataStatusFromNode(item.tone) : null;
  return (
    <span data-fix-status-label="" data-fix-status-word={item.statusLabel}>
      {status ? <StatusMark status={status} word={item.statusLabel} /> : <span className="plan-cell-sub">{item.statusLabel}</span>}
    </span>
  );
}

/** The stored fact, then the action (21e). A finding's figure column already states its fact. */
export function PlanAction({ item }: { item: PlanItem }) {
  return (
    <>
      {item.kind !== "finding" && item.fact ? (
        <p className="plan-fact" data-plan-fact="">
          {item.fact}
        </p>
      ) : null}
      <p className="plan-action" data-fix-action="">
        {item.loading ? <PendingRing /> : null}
        {item.loading ? " " : null}
        <DefinedCopy text={item.action} />
      </p>
      <PlanTargets item={item} />
      <PlanReviews item={item} />
    </>
  );
}

/** The fact-check review task: each flagged answer opens its stored answer, next to the fact and its source page. */
function PlanReviews({ item }: { item: PlanItem }) {
  if (!item.reviews?.length) return null;
  return (
    <ul className="plan-reviews" data-plan-reviews={item.id}>
      {item.reviews.map((answer) => {
        const focus: EvidenceFocus = { field: "sim", value: answer.answerFocus };
        return (
          <li key={answer.key} data-plan-review={answer.key}>
            <button
              type="button"
              className="plan-target"
              data-plan-review-quote=""
              data-ifai-open="aeo"
              data-ifai-tab="Run Details"
              data-ifai-evidence={formatEvidence(focus)}
              onClickCapture={() => setEvidenceFocus(focus)}
            >
              {engineLabel(answer.engine)}: &ldquo;{answer.quote || answer.prompt}&rdquo;
            </button>
            {answer.claim ? (
              <span className="plan-cell-sub" data-plan-review-fact="">
                {" "}
                Fact: {answer.claim}{" "}
                {answer.sourceUrl ? <ExternalLink href={answer.sourceUrl}>{brandName()} source</ExternalLink> : null}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** An Actuation item's suggested target sites; each opens Citation Ecosystem on that site's rows. */
function PlanTargets({ item }: { item: PlanItem }) {
  if (!item.targets?.sites.length) return null;
  return (
    <div className="plan-targets" data-plan-targets={item.id}>
      <span className="plan-cell-sub">{item.targets.label}:</span>
      <ul>
        {item.targets.sites.map((site) => {
          const focus: EvidenceFocus = { field: "domain", value: site.domain };
          return (
            <li key={site.domain}>
              <button
                type="button"
                className="plan-target"
                data-plan-target={site.domain}
                data-ifai-open="aeo"
                data-ifai-tab="Citation Ecosystem"
                data-ifai-evidence={formatEvidence(focus)}
                onClickCapture={() => setEvidenceFocus(focus)}
              >
                {site.domain}
              </button>
              <span className="plan-cell-sub">
                {" "}
                {targetAnswers(site)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Opens the evidence tab; a source action also lists the pages the answers cite. */
export function PlanEvidence({ item }: { item: PlanItem }) {
  // A source or site action opens Citation Ecosystem on that site's rows, and an engine or
  // question action opens Run Details on its answers, as the tabs' own links do.
  const focus: EvidenceFocus | null = item.evidence;
  return (
    <span>
      <button
        type="button"
        className="plan-open"
        data-ifai-open={item.open.spokeId}
        data-ifai-tab={item.open.tab}
        data-ifai-evidence={focus ? formatEvidence(focus) : undefined}
        onClickCapture={() => {
          landOnPlanItem(item.id);
          if (focus) setEvidenceFocus(focus);
        }}
        data-fix-open=""
      >
        Open {item.open.tab} →
      </button>
      {item.pages.length ? (
        <details className="plan-pages" data-plan-pages="">
          <summary>
            {item.pages.length} cited page{item.pages.length === 1 ? "" : "s"}
          </summary>
          <ul>
            {item.pages.slice(0, PAGE_LIMIT).map((page) => (
              <li key={page.url}>
                <ExternalLink href={page.url}>{page.title ?? page.url}</ExternalLink>
                <span className="plan-cell-sub">
                  {" "}
                  {page.answers} answer{page.answers === 1 ? "" : "s"}
                </span>
              </li>
            ))}
            {item.pages.length > PAGE_LIMIT ? (
              <li className="plan-cell-sub">
                {item.pages.length - PAGE_LIMIT} more on the {item.open.tab} tab
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}
    </span>
  );
}

/** S-05: Set aside on one item. The form opens full width above the columns (RoadmapSetAsideForm). */
export function PlanSetAside({ item, ctl }: { item: PlanItem; ctl: CheckSetAsides }) {
  if (!ctl.enabled) return null;
  const key = roadmapSetAsideKey(item);
  const open = ctl.formFor?.key === key && ctl.formFor.mode === "set_aside";
  return (
    <button
      type="button"
      className="cc-undo-btn roadmap-set-aside-btn"
      aria-expanded={open}
      data-set-aside-open={key}
      onClick={() => ctl.toggleForm(key, "set_aside")}
    >
      Set aside
    </button>
  );
}

/**
 * The shared set-aside form (reason, note, name) for the item whose Set aside was clicked, across
 * the full width of the tab and scrolled into view, so it is never squeezed into one column. The
 * Roadmap is a list, not a table, so it renders the form itself rather than SetAsideFormRow.
 */
export function RoadmapSetAsideForm({ ctl, plan }: { ctl: CheckSetAsides; plan: readonly PlanItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = ctl.formFor?.key ?? null;
  const item = key ? plan.find((entry) => roadmapSetAsideKey(entry) === key) : null;
  const shown = Boolean(item && !ctl.active.has(key!));
  useEffect(() => {
    if (shown) ref.current?.scrollIntoView({ block: "nearest" });
  }, [key, shown]);
  if (!item || !shown) return null;
  return (
    <div ref={ref} className="content-box roadmap-set-aside" data-roadmap-set-aside-form={key}>
      <SetAsideForm
        checkKey={ctl.checkKey}
        subject={`${item.title} on ${ctl.checkName}`}
        onCancel={ctl.closeForm}
        onSubmit={async (input) => {
          const result = await ctl.setAside({ ...input, entityKey: key!, entityLabel: item.title });
          if (result.ok) ctl.closeForm();
          return result;
        }}
      />
    </div>
  );
}

/** The owners picked on Priorities in this browser, so the file names the same owner. */
function priorityOwners(): RoadmapOwners {
  try {
    const raw = window.localStorage.getItem(clientStorageKey("ifai:fender:command-center"));
    return raw ? ownersFromStore(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/** Saves text as a CSV file in the browser. */
function saveCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** S-05: Download CSV of exactly the items on screen, column by column, without set-aside items. */
export function RoadmapDownload({ items, setAside, pending }: { items: readonly PlanItem[]; setAside: number; pending: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (pending || !items.length) return null;
  const onDownload = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const focus = staffFocus(activeClient().roadmapFocusCategory);
      const asOf = await loadDashboardAsOf();
      saveCsv(
        roadmapCsv({
          items,
          setAside,
          focus: focus.kind === "category" ? focus.key : null,
          owners: priorityOwners(),
          origin: window.location.origin,
          clientKey: activeClientKey(),
          defaultKey: defaultClientKey(),
          today: new Date(),
          asOf: asOf.asOf,
        }),
        exportFileName(ROADMAP_EXPORT_TABLE),
      );
    } catch {
      setMessage(DOWNLOAD_FAILED);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="roadmap-download" data-roadmap-download="">
      <button
        type="button"
        className="table-download-btn"
        data-table-download={ROADMAP_EXPORT_TABLE}
        disabled={busy}
        onClick={() => void onDownload()}
      >
        {busy ? "Preparing CSV…" : "Download CSV"}
      </button>
      {message ? (
        <span className="table-toolbar-error" role="status" data-table-download-error="">
          {message}
        </span>
      ) : null}
    </div>
  );
}
