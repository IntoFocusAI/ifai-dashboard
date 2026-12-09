"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EstimateTrail } from "@/components/v3/live/estimates/EstimateTrail";
import "@/components/v3/live/estimates/estimate-trail.css";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { StatusGlyph } from "@/components/v3/live/StatusMark";
import { dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import type { StoryAction, StoryDollar, StoryEvidence, StoryOpen } from "@/lib/story/types";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";

type Open = (spokeId: string, subTab?: string) => void;

const go = (onOpen: Open, open: StoryOpen) => () => onOpen(open.spokeId, open.subTab);

/**
 * The shared custom tooltip on a whole card (custom-tooltips rule): a nested focusable term
 * inside a button is not allowed, so the button carries the term attributes itself.
 */
export function tip(label: string, desc: string | null | undefined, base: string) {
  if (!desc) return { className: base };
  return { className: `${base} ifai-term story-has-tip`, "data-ifai-tooltip-title": label, "data-ifai-tooltip-desc": desc };
}

/** A status mark with its word: never color alone (Red never alone). */
export function Mark({ tone, word }: { tone: StoryEvidence["tone"]; word: string | null }) {
  const status = dataStatusFromNode(tone);
  if (!status || !word) return null;
  return (
    <span className={`story-mark data-status-${status}`} data-story-mark={status}>
      <StatusGlyph status={status} />
      <span>{word}</span>
    </span>
  );
}

/** "66 of 1,014 listings with an active offer": the N of M in bold, the words after it muted. */
export function Figure({ text }: { text: string }) {
  const m = /^((?:in )?[\d,]+\*? of [\d,]+)(.*)$/.exec(text);
  if (!m) return <PendingFigure value={text} />;
  return (
    <>
      <span data-story-figure-text>{m[1]}</span>
      {m[2] ? <span className="story-evidence-unit">{m[2]}</span> : null}
    </>
  );
}

/** One evidence row: the plain label, then the figure as N of M with its status mark. */
export function EvidenceRow({ row, live, onOpen }: { row: StoryEvidence; live?: ReactNode; onOpen: Open }) {
  return (
    <button type="button" {...tip(row.label, row.tip, `story-evidence tone-${row.tone}`)} data-story-figure={row.key} data-story-tab={row.open.subTab ?? ""} onClick={go(onOpen, row.open)}>
      <span className="story-evidence-label">{row.label}</span>
      <span className="story-evidence-figure-row">
        <span className="story-evidence-figure">{live ? <span data-story-figure-text>{live}</span> : <Figure text={row.figure} />}</span>
        <Mark tone={row.tone} word={row.statusWord} />
      </span>
    </button>
  );
}

/** Opens the figure's trail (inputs, sources, formula) over the canvas, or Revenue Estimates. */
export function useTrail() {
  const [host, setHost] = useState<Element | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setHost(null);
    ref.current?.focus();
  }, []);
  const show = useCallback(() => setHost(ref.current?.closest(".ifai-canvas") ?? document.body), []);
  return { host, ref, close, show };
}

const ESTIMATES = { spokeId: "suggestions", subTab: "Revenue Estimates" };

/** The story's one dollar figure: "Analyst estimate, a month", the middle figure, its label. */
export function DollarCard({ dollar, onOpen, compact = false }: { dollar: StoryDollar; onOpen: Open; compact?: boolean }) {
  const { ref: trailRef, host: trailHost, show: showTrail, close: closeTrail } = useTrail();
  return (
    <>
      <button
        ref={trailRef}
        type="button"
        {...tip(dollar.label || "Analyst estimate", dollar.tip, `story-dollar${compact ? " is-compact" : ""}`)}
        data-story-figure={dollar.key}
        data-story-trail={dollar.trail?.lineId ?? undefined}
        aria-haspopup={dollar.trail ? "dialog" : undefined}
        onClick={dollar.trail ? showTrail : go(onOpen, ESTIMATES)}
      >
        <span className="story-dollar-role">Analyst estimate, a month</span>
        <span className="story-dollar-figure" data-story-figure-text>
          <PendingFigure value={dollar.figure} />
        </span>
        {dollar.label ? <span className="story-dollar-label">{dollar.label}</span> : null}
      </button>
      {dollar.trail && trailHost ? createPortal(<EstimateTrail result={dollar.trail} onClose={closeTrail} />, trailHost) : null}
    </>
  );
}

/** Summary's ledger: won back to date beside still open, in the dollar card's space (ST-09). */
export function LedgerCard({
  open,
  wonBack,
  onOpen,
  openLabel = "Still open",
  wonKey = "summary-won-back",
}: {
  open: StoryDollar | null;
  wonBack: ReactNode;
  onOpen: Open;
  /** Catalog Health's strip names its total here ("Catalog Health total"). */
  openLabel?: string;
  wonKey?: string;
}) {
  const { ref: trailRef, host: trailHost, show: showTrail, close: closeTrail } = useTrail();
  return (
    <div className="story-ledger" data-story-ledger>
      <span className="story-dollar-role">Analyst estimate, a month</span>
      <div className="story-ledger-pair">
        <div className="story-ledger-cell" data-story-figure={wonKey}>
          <span className="story-ledger-figure is-won">{wonBack}</span>
          <span className="story-dollar-label">Won back to date</span>
        </div>
        {open ? (
          <button
            ref={trailRef}
            type="button"
            {...tip(openLabel, open.tip, "story-ledger-cell")}
            data-story-figure={open.key}
            data-story-trail={open.trail?.lineId ?? undefined}
            aria-haspopup={open.trail ? "dialog" : undefined}
            onClick={open.trail ? showTrail : go(onOpen, ESTIMATES)}
          >
            <span className="story-ledger-figure" data-story-figure-text>
              <PendingFigure value={open.figure} />
            </span>
            <span className="story-dollar-label">{openLabel}</span>
          </button>
        ) : null}
      </div>
      {open?.trail && trailHost ? createPortal(<EstimateTrail result={open.trail} onClose={closeTrail} />, trailHost) : null}
    </div>
  );
}

/** The top action: rank, a verb-first action, one context line with N of M. */
export function ActionCard({ action, onOpen, slim = false }: { action: StoryAction; onOpen: Open; slim?: boolean }) {
  const status = dataStatusFromNode(action.tone);
  // Red never alone: the mark carries the central ranking's word.
  const word = action.tone === "danger" ? "Critical" : action.tone === "warning" ? "At risk" : null;
  if (slim) {
    // The card layout's one row: rank, the verb-first action, its mark; the context line goes to the tooltip.
    return (
      <button type="button" {...tip(action.title, action.context || null, `story-action is-slim tone-${action.tone}`)} data-story-action={action.id} data-story-tab={action.open.subTab ?? ""} onClick={go(onOpen, action.open)}>
        <span className="story-action-rank" aria-label={`Next action ${action.rank}`}>
          #{action.rank}
        </span>
        <span className="story-action-title">{action.title}</span>
        {status && word ? (
          <span className={`story-mark data-status-${status}`}>
            <StatusGlyph status={status} />
            <span>{word}</span>
          </span>
        ) : null}
      </button>
    );
  }
  return (
    <button type="button" {...tip(action.title, action.context || null, `story-action tone-${action.tone}`)} data-story-action={action.id} data-story-tab={action.open.subTab ?? ""} onClick={go(onOpen, action.open)}>
      <span className="story-action-role">
        Next action <span className="story-action-rank">#{action.rank}</span>
        {status && word ? (
          <span className={`story-mark data-status-${status}`}>
            <StatusGlyph status={status} />
            <span>{word}</span>
          </span>
        ) : null}
      </span>
      <span className="story-action-title">{action.title}</span>
      {action.context ? <span className="story-action-context">{action.context}</span> : null}
    </button>
  );
}

/** The three-action setting: compact rows, rank and title only. */
export function ActionRows({ actions, onOpen }: { actions: StoryAction[]; onOpen: Open }) {
  return (
    <div className="story-action-rows" data-story-action-rows>
      <span className="story-dollar-role">Next actions</span>
      {actions.map((action) => (
        <button key={action.id} type="button" {...tip(action.title, action.context || null, `story-action-row tone-${action.tone}`)} data-story-action={action.id} data-story-tab={action.open.subTab ?? ""} onClick={go(onOpen, action.open)}>
          <span className="story-action-rank">#{action.rank}</span>
          <span className="story-action-row-title">{action.title}</span>
        </button>
      ))}
    </div>
  );
}

/** The action slot while Action Items' order is still read: the shared loading ring, never an empty gap. */
export function ActionPending({ count }: { count: 1 | 3 }) {
  return (
    <div className={count === 3 ? "story-action-rows" : "story-action"} data-story-action-pending={count}>
      <span className="story-dollar-role">{count === 3 ? "Next actions" : "Next action"}</span>
      <span className="story-action-title">
        <PendingFigure value={PENDING_FIGURE_WORD} />
      </span>
    </div>
  );
}
