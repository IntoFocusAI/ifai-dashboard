"use client";

import { NeedHelpButton } from "@/components/v3/live/need-help/NeedHelpButton";
import { priorityActionPath } from "@/components/v3/live/need-help/paths";
import { activeClientKey, defaultClientKey } from "@/lib/client/active-client";
import { evidenceHref } from "@/lib/export/roadmap-csv";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import type { PriorityItem } from "@/lib/canvas-sdk/types";

/** N-07 on an Action Items or Roadmap row: the link opens the row's evidence tab, as Open does. */
export function PlanNeedHelp({ item }: { item: PlanItem }) {
  return (
    <NeedHelpButton
      actionId={item.id}
      actionTitle={item.title}
      actionPath={evidenceHref(item, activeClientKey(), defaultClientKey(), null)}
    />
  );
}

/** N-07 on a Priorities card. */
export function PriorityNeedHelp({ item }: { item: PriorityItem }) {
  return (
    <NeedHelpButton
      actionId={item.id}
      actionTitle={item.title}
      actionPath={priorityActionPath(item, activeClientKey(), defaultClientKey())}
      className="cc-owner-btn cc-done-btn"
    />
  );
}
