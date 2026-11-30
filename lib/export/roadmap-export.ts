import { parseAiSelectionScope, type AiSelectionScope } from "@/lib/ai-search/selection";
import { activeClient, activeClientKey, defaultClientKey } from "@/lib/client/active-client";
import { loadActionItemsPlan, liveActionItemsReads } from "@/lib/export/action-items-export";
import { loadDashboardAsOf } from "@/lib/export/as-of";
import {
  ROADMAP_CSV_HEADER,
  ROADMAP_EXPORT_TABLE,
  evidenceHref,
  ownersFromStore,
  parseOrigin,
  roadmapCsvRow,
  roadmapItems,
  roadmapOwner,
  setAsideCount,
  withoutSetAsides,
  type RoadmapOwners,
} from "@/lib/export/roadmap-csv";
import { loadSetAsideStatus } from "@/lib/export/set-aside-status";
import type { ExportSource, SourceRead } from "@/lib/export/types";
import { formatInt } from "@/lib/fender-canvas/format";
import { staffFocus, type PlanFocus } from "@/lib/fender-canvas/roadmap-focus";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import { SET_ASIDE_CHECKS } from "@/lib/set-aside/keys";

const DEFAULT_SCOPE: AiSelectionScope = { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: true };

function plural(count: number, one: string, many: string): string {
  return `${formatInt(count)} ${count === 1 ? one : many}`;
}

/** The Roadmap as a download: every item in its column, column by column, without the set-aside ones. */
export function roadmapExportSource(input: {
  plan: readonly PlanItem[];
  cleared: { has: (key: string) => boolean };
  owners: RoadmapOwners;
  origin: string | null;
  today: Date;
  asOf: string;
  focus: PlanFocus;
}): ExportSource {
  const setAside = setAsideCount(input.plan, input.cleared);
  const items = roadmapItems(withoutSetAsides(input.plan, input.cleared));
  const client = activeClientKey();
  const fallback = defaultClientKey();
  const filters = [
    input.focus.kind === "category" ? `Focus: ${input.focus.key}.` : null,
    setAside ? `${plural(setAside, "item", "items")} set aside or done, left out.` : null,
  ].filter((part): part is string => Boolean(part));
  return {
    table: ROADMAP_EXPORT_TABLE,
    header: [...ROADMAP_CSV_HEADER],
    rows: items.map((item) =>
      roadmapCsvRow(item, input.today, roadmapOwner(item, input.owners), evidenceHref(item, client, fallback, input.origin)),
    ),
    filter: filters.length ? filters.join(" ") : null,
    sort: "Days 1 to 30, then Days 31 to 60, then Days 61 to 90; priority order within each.",
    population: `${plural(items.length, "plan item", "plan items")} in three phases`,
    asOf: input.asOf,
  };
}

/** Download CSV for the Roadmap (S-05), on the date pill's selection, with the viewer's Priorities owners. */
export async function loadRoadmapSource(scope: Record<string, unknown> | null = null): Promise<SourceRead> {
  try {
    const focus = staffFocus(activeClient().roadmapFocusCategory);
    const selection = parseAiSelectionScope(scope?.ai) ?? DEFAULT_SCOPE;
    const [read, asOf, cleared] = await Promise.all([
      loadActionItemsPlan(liveActionItemsReads(selection), focus),
      loadDashboardAsOf(),
      loadSetAsideStatus(SET_ASIDE_CHECKS.commandCenterQueue),
    ]);
    // Without the set-asides the file could list items the screen left out, so it is not made.
    if (cleared === "failed") return { ok: false, message: "The set-aside items could not be read. Try again." };
    return {
      ok: true,
      source: roadmapExportSource({
        plan: read.plan,
        cleared,
        owners: ownersFromStore(scope?.owners),
        origin: parseOrigin(scope?.origin),
        today: new Date(),
        asOf: asOf.asOf,
        focus,
      }),
    };
  } catch {
    return { ok: false, message: "The plan could not be read. Try again." };
  }
}
