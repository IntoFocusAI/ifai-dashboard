"use client";

import type { CSSProperties, ReactNode } from "react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { UnreadMark } from "@/components/v3/live/ai-search/UnreadMark";
import { dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { Mark, tip } from "@/lib/canvas-sdk/story/StoryParts";
import type { Story, StoryCard, StoryEvidence, StoryTrend } from "@/lib/story/types";
import "@/lib/canvas-sdk/story/story-card.css";

type Open = (spokeId: string, subTab?: string) => void;

/** The shared custom tooltip on a span that keeps its own class. No tooltip: the class alone. */
function termAttrs(className: string, title: string, desc: string | null | undefined) {
  const attrs = figureTipAttrs(title, desc);
  return { ...attrs, className: [className, attrs.className].filter(Boolean).join(" ") };
}

/** "▼ 1 pt": whole points from 1, one decimal below; its color says better or worse. */
export function deltaText(delta: number): string {
  const size = Math.abs(delta);
  const value = size >= 1 ? String(Math.round(size)) : size.toFixed(1);
  return `${delta > 0 ? "▲" : delta < 0 ? "▼" : "="} ${value} ${value === "1" ? "pt" : "pts"}`;
}

const W = 92;
const H = 36;

/** The trend: a line with a soft fill, its end dot the card's big figure. */
function Sparkline({ points, label }: { points: number[]; label: string }) {
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || 1;
  const xy = points.map((p, i) => [3 + (i * (W - 6)) / Math.max(1, points.length - 1), 3 + (1 - (p - lo) / span) * (H - 6)] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [ex, ey] = xy[xy.length - 1];
  return (
    <span className="story-card-spark">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <path d={`M${xy[0][0].toFixed(1)},${H} L${line.replace(/ /g, " L")} L${ex.toFixed(1)},${H} Z`} className="story-card-spark-fill" />
        <polyline points={line} className="story-card-spark-line" />
        <circle cx={ex} cy={ey} r="2.8" className="story-card-spark-dot" />
      </svg>
      {label ? <span className="story-card-spark-label">{label}</span> : null}
    </span>
  );
}

/** Summary and Catalog Health's focal card (mockup by Worker 38.6, approved 9 Dec 2026). */
export function StoryCardView({ card, trend, why, higherIsWorse, onOpen }: { card: StoryCard; trend: StoryTrend | null; why: Story["why"]; higherIsWorse: boolean; onOpen: Open }) {
  const status = card.status ? dataStatusFromNode(card.status.tone) : null;
  const delta = trend?.delta ?? null;
  const better = delta != null && (higherIsWorse ? delta < 0 : delta > 0);
  // A change under 1 point reads Steady: no status color on it (color never alone, StatusMark rules).
  const deltaStatus = delta == null || Math.abs(delta) < 1 ? null : better ? "good" : "bad";
  const style = { "--story-card-tone": status ? `var(--status-${status})` : "var(--border-dark)" } as CSSProperties;
  return (
    <div className="story-card" data-story-card={card.kind} data-story-status={status ?? "none"} style={style}>
      <div className="story-card-top">
        <span className="story-card-title">{card.title}</span>
        {card.status && status ? <Mark tone={card.status.tone} word={card.status.word} /> : card.status ? <span className="story-card-word">{card.status.word}</span> : null}
      </div>
      <span className="story-card-sub">{card.subtitle}</span>
      <div className="story-card-hero">
        {/* With no earlier window, why no change shows lives in this tooltip only (let the data speak). */}
        <span className="story-card-figure">
          <span data-story-card-big {...termAttrs("story-card-big", card.title, trend?.delta == null ? (trend?.tip ?? null) : null)}>
            <PendingFigure value={card.big} />
          </span>
          {/* A-12: unread answers are left out of the count; the same asterisk and tooltip as AI Search Visibility. */}
          {card.unread ? <UnreadMark tally={card.unread} testId="story-card-unread" /> : null}
        </span>
        {trend && trend.points.length > 1 ? (
          <span {...termAttrs("story-card-trend", "Trend", trend.tip)}>
            <Sparkline points={trend.points} label={trend.label} />
          </span>
        ) : null}
      </div>
      {card.count ? (
        <p className="story-card-caption" data-story-figure={card.key}>
          {card.countLead}
          <span {...figureTipAttrs(card.title, card.tip)}>
            <b data-story-figure-text>{card.count}</b>
          </span>
          {card.countUnit}
          {delta != null ? (
            <>
              {" · "}
              <span {...termAttrs(`story-card-delta${deltaStatus ? ` data-status-${deltaStatus}` : ""}`, "Change", trend?.tip ?? null)} data-story-delta>
                {deltaText(delta)}
                {trend?.since ? ` ${trend.since}` : ""}
              </span>
            </>
          ) : null}
        </p>
      ) : null}
      {card.ranks.length ? (
        <>
          <div className="story-card-divider" />
          <div className="story-card-rank-head">
            <span>{card.rankTitle}</span>
            <button type="button" className="story-why" data-story-why data-story-tab={why.open.subTab ?? ""} onClick={() => onOpen(why.open.spokeId, why.open.subTab)}>
              {why.label}
            </button>
          </div>
          <ol className="story-card-ranks">
            {card.ranks.map((row) => (
              <li key={`${row.rank}-${row.label}`} className={row.own ? "is-own" : undefined} data-story-rank={row.rank}>
                <span className="story-card-rank-n">{row.rank}</span>
                <span {...termAttrs("story-card-rank-label", row.label, row.tip ?? null)}>
                  {row.label}
                </span>
                <span className="story-card-bar">
                  <i style={{ width: `${Math.max(4, Math.round(row.value * 100))}%` }} />
                </span>
                <span className="story-card-rank-value">{row.text}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <button type="button" className="story-why" data-story-why data-story-tab={why.open.subTab ?? ""} onClick={() => onOpen(why.open.spokeId, why.open.subTab)}>
          {why.label}
        </button>
      )}
    </div>
  );
}

/** One short muted analysis line: the label, then its N of M in bold. Opens the figure's tab. */
export function EvidenceLine({ row, live, onOpen }: { row: StoryEvidence; live?: ReactNode; onOpen: Open }) {
  const m = /^((?:in )?[\d,]+\*? of [\d,]+)(.*)$/.exec(row.figure);
  return (
    <button type="button" {...tip(row.label, row.tip, "story-line")} data-story-figure={row.key} data-story-tab={row.open.subTab ?? ""} onClick={() => onOpen(row.open.spokeId, row.open.subTab)}>
      {row.label}:{" "}
      {live ? (
        <b data-story-figure-text>{live}</b>
      ) : m ? (
        <>
          <b data-story-figure-text>{m[1]}</b>
          {m[2]}
        </>
      ) : (
        <b data-story-figure-text>
          <PendingFigure value={row.figure} />
        </b>
      )}
      .
    </button>
  );
}
