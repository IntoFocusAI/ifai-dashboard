"use client";

import { figureTipAttrs } from "@/components/v3/live/FigureTip";
import { PARTIAL_MARK } from "@/lib/fender-canvas/canvas-reads";
import { UNREAD_TIP_TITLE, unreadTip } from "@/lib/ai-search/answer-readings";
import type { OutcomeTally } from "@/lib/ai-search/run-metrics";

/** Unread answers left out of a tally, and the read answers it counts (answered, errors out). */
export function readOf(tally: Pick<OutcomeTally, "answered" | "unread">): { read: number; unread: number } {
  return { read: tally.answered - tally.unread, unread: tally.unread };
}

/**
 * FDD A-12 (Brian Magazu, 9 Dec 2026): a win figure counts read answers only. When answers in the
 * selection are not read yet, the figure carries the partial asterisk, as Head to head does; its
 * tooltip gives N of M answers read and why the rest are left out. Nothing when every answer is read.
 */
export function UnreadMark({ tally, testId = "unread" }: { tally: Pick<OutcomeTally, "answered" | "unread">; testId?: string }) {
  const { read, unread } = readOf(tally);
  if (unread <= 0) return null;
  return (
    <span
      {...figureTipAttrs(UNREAD_TIP_TITLE, unreadTip(read, unread), testId)}
      className="ifai-term partial-figure-mark"
      data-ai-unread={unread}
    >
      {PARTIAL_MARK}
    </span>
  );
}
