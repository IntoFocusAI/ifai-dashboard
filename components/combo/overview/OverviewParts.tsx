"use client";

import type { ReactNode } from "react";
import { StatusMark } from "@/components/v3/live/StatusMark";
import type { DataStatus } from "@/lib/canvas-sdk/data-status";

/** A span that opens the shared definition tooltip when `desc` is set (never a native title). */
export function Term({
  title,
  desc,
  className,
  children,
}: {
  title: string;
  desc: string | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  if (!desc) return <span className={className}>{children}</span>;
  return (
    <span
      className={`ifai-term${className ? ` ${className}` : ""}`}
      data-ifai-tooltip-title={title}
      data-ifai-tooltip-desc={desc}
      tabIndex={0}
      aria-label={`${title}: ${desc}`}
    >
      {children}
    </span>
  );
}

/** A figure in its status color, followed by the mark and word (X-34). No status: plain ink. */
export function Figure({
  value,
  status,
  word,
  title,
  note,
  className = "",
}: {
  value: string;
  status: DataStatus | null;
  word?: string;
  title: string;
  note: string | null;
  className?: string;
}) {
  return (
    <span className={`ov-figure ${className}`}>
      <Term title={title} desc={note} className={`ov-figure-value${status ? ` ov-tone-${status}` : ""}`}>
        {value}
      </Term>
      {status ? <StatusMark status={status} word={word} /> : null}
    </span>
  );
}

/** Section heading row: eyebrow title on the left, optional links on the right. */
export function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="ov-sechead">
      <h2 id={id} className="combo-eyebrow">
        {title}
      </h2>
      {children ? <div className="ov-sechead-r">{children}</div> : null}
    </div>
  );
}

/** "N of M" share bar: the measured part in the accent, the rest in a hairline track. */
export function ShareBar({ part, total, label }: { part: number; total: number; label: string }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (part / total) * 100)) : 0;
  return (
    <span className="ov-bar" role="img" aria-label={label}>
      <i style={{ width: `${pct}%` }} />
    </span>
  );
}
