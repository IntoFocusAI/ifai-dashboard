"use client";

import type { CSSProperties, ReactNode } from "react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PendingFigure } from "@/components/v3/live/PendingFigure";
import { UnreadMark } from "@/components/v3/live/ai-search/UnreadMark";
import { dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { Mark, tip } from "@/lib/canvas-sdk/story/StoryParts";
import { deltaText, sparkRange, STEADY_BELOW } from "@/lib/story/cards";
import type { Story, StoryCard, StoryChart, StoryEvidence, StoryTrend } from "@/lib/story/types";
import "@/lib/canvas-sdk/story/story-card.css";

type Open = (spokeId: string, subTab?: string) => void;

/** The shared custom tooltip on a span that keeps its own class. No tooltip: the class alone. */
function termAttrs(className: string, title: string, desc: string | null | undefined) {
  const attrs = figureTipAttrs(title, desc);
  return { ...attrs, className: [className, attrs.className].filter(Boolean).join(" ") };
}

const W = 92;
const H = 36;

/** The trend: a line with a soft fill, its end dot the card's big figure. A flat line stays flat (sparkRange). */
function Sparkline({ points, label }: { points: number[]; label: string }) {
  const { lo, hi } = sparkRange(points);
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

/** A meter for one share with no history, or bars whose last bar is the big figure (option B). */
function ChartView({ chart }: { chart: StoryChart }) {
  if (chart.kind === "meter") {
    const width = Math.max(0, Math.min(1, chart.value / 100)) * (W - 6);
    return (
      <span className="story-card-spark" data-story-chart="meter">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          <rect x="3" y="15" width={W - 6} height="6" rx="3" className="story-card-meter-rest" />
          <rect x="3" y="15" width={width} height="6" rx="3" fill="currentColor" />
          <circle cx={3 + width} cy="18" r="2.8" className="story-card-spark-dot" />
        </svg>
        <span className="story-card-spark-label">{chart.label}</span>
      </span>
    );
  }
  const n = chart.bars.length;
  const gap = 4;
  const bw = (W - 6 - gap * (n - 1)) / Math.max(1, n);
  return (
    <span className="story-card-spark" data-story-chart="bars">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        {chart.bars.map((bar, i) => {
          const h = Math.max(1.5, bar.value * 24);
          const x = 3 + i * (bw + gap);
          return (
            <g key={bar.label}>
              <rect x={x} y={26 - h} width={bw} height={h} rx="1.5" className={bar.last ? undefined : "story-card-bar-rest"} fill={bar.last ? "currentColor" : undefined} />
              <text x={x + bw / 2} y="35" textAnchor="middle" className="story-card-bar-tick">
                {bar.label}
              </text>
            </g>
          );
        })}
      </svg>
      <span className="story-card-spark-label">{chart.label}</span>
    </span>
  );
}

/**
 * A story's focal card (mockups by Worker 38.6, approved 9 Dec 2026, and Worker 38.33, approved
 * 10 Dec 2026). higherIsWorse null: the share has no good-or-bad rule, so its change has no color.
 */
export function StoryCardView({ card, trend, why, higherIsWorse, onOpen }: { card: StoryCard; trend: StoryTrend | null; why: Story["why"]; higherIsWorse: boolean | null; onOpen: Open }) {
  const status = card.status ? dataStatusFromNode(card.status.tone) : null;
  const delta = trend?.delta ?? null;
  const better = delta != null && (higherIsWorse ? delta < 0 : delta > 0);
  // A change under 1 point reads Steady: no status color on it (color never alone, StatusMark rules).
  const deltaStatus = delta == null || higherIsWorse == null || Math.abs(delta) < STEADY_BELOW ? null : better ? "good" : "bad";
  const chart = card.chart ?? null;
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
          <span data-story-card-big {...termAttrs("story-card-big", card.title, chart ? card.tip : trend?.delta == null ? (trend?.tip ?? null) : null)}>
            <PendingFigure value={card.big} />
          </span>
          {/* A-12: unread answers are left out of the count; the same asterisk and tooltip as AI Search Visibility. */}
          {card.unread ? <UnreadMark tally={card.unread} testId="story-card-unread" /> : null}
        </span>
        {chart ? (
          <span {...termAttrs("story-card-trend", chart.label, chart.tip)}>
            <ChartView chart={chart} />
          </span>
        ) : trend && trend.points.length > 1 ? (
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

/** One short muted analysis line: the label, then its N of M in bold. Opens the figure's tab. `rank` (1 highest) lets the column drop it to fit. */
export function EvidenceLine({ row, live, onOpen, rank }: { row: StoryEvidence; live?: ReactNode; onOpen: Open; rank?: number }) {
  const m = /^((?:in )?[\d,]+\*? of [\d,]+)(.*)$/.exec(row.figure);
  return (
    <button type="button" {...tip(row.label, row.tip, "story-line")} data-story-fit-line={rank} data-story-figure={row.key} data-story-tab={row.open.subTab ?? ""} onClick={() => onOpen(row.open.spokeId, row.open.subTab)}>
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
