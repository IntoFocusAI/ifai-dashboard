"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { CHART_COLORS } from "@/lib/canvas-sdk/data-status";
import { formatMoneyShort } from "@/lib/fender-canvas/format";
import type { ProgressPoint } from "@/lib/roadmap/progress";
import { CHART_AXIS_NOTE, chartAria, chartPointTip, progressShortDate } from "@/components/v3/live/progress/progress-copy";

const HEIGHT = 190;
const PAD = { top: 14, right: 16, bottom: 26, left: 52 };
const DAY = 86_400_000;

/** Round the top of the axis up to 1, 2 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((m) => m * power >= value) ?? 10;
  return step * power;
}

/** The first and last dates on the axis, and the middle day when there is room. */
function dateTicks(start: number, end: number): number[] {
  const days = Math.max(0, Math.round((end - start) / DAY));
  if (days === 0) return [start];
  if (days < 2) return [start, end];
  return [start, start + Math.round(days / 2) * DAY, end];
}

/**
 * The cumulative won-back line (a step: the figure only changes on a day with a Done). An empty
 * series draws the axis with a flat $0 line from the tracking day to today. One series, so no legend;
 * each Done day has a marker with its figure in the custom tooltip.
 */
export function ProgressChart({ points }: { points: readonly ProgressPoint[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(240, Math.round(el.clientWidth)));
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, []);

  const start = Date.parse(`${points[0].date}T00:00:00Z`);
  const end = Math.max(start, Date.parse(`${points[points.length - 1].date}T00:00:00Z`));
  const top = niceMax(Math.max(...points.map((p) => p.mid)));
  const empty = points.every((p) => p.mid === 0);
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (iso: string) => PAD.left + (end === start ? 0 : ((Date.parse(`${iso}T00:00:00Z`) - start) / (end - start)) * plotW);
  const y = (value: number) => PAD.top + plotH - (value / top) * plotH;
  const yTicks = empty ? [0] : [0, top / 2, top];

  let path = `M${x(points[0].date)},${y(points[0].mid)}`;
  for (const point of points.slice(1)) path += ` H${x(point.date)} V${y(point.mid)}`;
  if (end === start) path += ` H${PAD.left + plotW}`;
  const marked = points.filter((p) => p.added > 0);
  const total = marked.reduce((n, p) => n + p.added, 0);

  return (
    <div ref={ref} className="progress-chart" data-progress-chart={empty ? "empty" : "series"}>
      <svg width={width} height={HEIGHT} role="img" aria-label={chartAria(marked.length, total)}>
        <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + plotH} className="progress-axis" />
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(tick)} y2={y(tick)} className={tick === 0 ? "progress-axis" : "progress-grid"} />
            <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="progress-tick">
              {formatMoneyShort(tick)}
            </text>
          </g>
        ))}
        {dateTicks(start, end).map((tick, i, all) => (
          <text
            key={tick}
            x={x(new Date(tick).toISOString().slice(0, 10))}
            y={HEIGHT - 8}
            textAnchor={i === 0 ? "start" : i === all.length - 1 ? "end" : "middle"}
            className="progress-tick"
          >
            {progressShortDate(new Date(tick).toISOString())}
          </text>
        ))}
        <path d={path} fill="none" stroke={CHART_COLORS.measured} strokeWidth={2} strokeLinejoin="round" data-progress-line="" />
        {marked.map((point) => (
          <g key={point.date} {...figureTipAttrs("Won back to date", chartPointTip(point.date, point.mid, point.added), "progress-point")} role="img">
            <circle cx={x(point.date)} cy={y(point.mid)} r={12} fill="transparent" />
            <circle cx={x(point.date)} cy={y(point.mid)} r={4.5} fill={CHART_COLORS.measured} stroke="var(--bg-card)" strokeWidth={2} />
          </g>
        ))}
      </svg>
      <p className="progress-axis-note">{CHART_AXIS_NOTE}</p>
    </div>
  );
}
