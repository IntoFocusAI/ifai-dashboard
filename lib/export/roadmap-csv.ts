import { formatEvidence } from "@/lib/ai-search/evidence-focus";
import { tabSlug } from "@/lib/canvas-sdk/canvas-url-state";
import type { PriorityOwner } from "@/lib/canvas-sdk/types";
import { csvDocument, provenanceRows } from "@/lib/export/csv";
import type { ExportRow } from "@/lib/export/types";
import { formatInt } from "@/lib/fender-canvas/format";
import { priorityFromPlan, priorityId } from "@/lib/fender-canvas/command-center-from-live";
import { fixListCells } from "@/lib/fender-canvas/roadmap-plan-read";
import { PLAN_PHASES, phaseItems, rankPlan, type PlanItem } from "@/lib/fender-canvas/roadmap-plan";

/*
 * S-05: the Roadmap's set-aside and its CSV. The CSV is made in the browser from the items on
 * screen: a server rebuild of the plan can differ by an item or two from the browser's (focus
 * windows, estimate rows), and the file must list exactly what the Roadmap shows.
 *
 * A Roadmap item is set aside on the Priorities check ("command_center_queue"), keyed by its
 * Priorities id. That check only accepts keys of 2 to 60 characters a-z, 0-9 and "-"
 * (private.check_issue_input), so the id is written in that form: "finding:map_leakage" becomes
 * "finding-map-leakage". The ids Priorities keeps ("buybox-suppression", "map-leakage") are
 * already in that form, so for them one record serves both surfaces.
 */

/** The file stem and the download button's id: "roadmap-plan-2026-11-30.csv". */
export const ROADMAP_EXPORT_TABLE = "roadmap-plan";

const QUEUE_KEY_MAX = 60;

/** A short stable hash, so two long ids cut to the same prefix keep different keys. */
function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Any id as a queue-item key the set-aside check accepts: ^[a-z0-9-]{2,60}$. */
export function queueItemKey(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug === id && slug.length >= 2 && slug.length <= QUEUE_KEY_MAX) return slug;
  const fitted = slug.length >= 2 ? slug : `item-${slug}`;
  if (fitted.length <= QUEUE_KEY_MAX) return fitted;
  return `${fitted.slice(0, QUEUE_KEY_MAX - 9).replace(/-+$/, "")}-${shortHash(id)}`;
}

/** The set-aside entity key of a plan item: its Priorities id, in the form the check accepts. */
export function roadmapSetAsideKey(item: Pick<PlanItem, "id">): string {
  return queueItemKey(priorityId(item.id));
}

/**
 * The plan without the items the team set aside or marked done, ranked again so the three columns
 * rebalance (the half-column cap of decision 133 holds on what is left). Unchanged when nothing
 * on the plan is set aside.
 */
export function withoutSetAsides(plan: readonly PlanItem[], cleared: { has: (key: string) => boolean }): PlanItem[] {
  const kept = plan.filter((item) => !cleared.has(roadmapSetAsideKey(item)));
  return kept.length === plan.length ? [...plan] : rankPlan(kept);
}

/** Items set aside that the plan would otherwise list (any column or none). */
export function setAsideCount(plan: readonly PlanItem[], cleared: { has: (key: string) => boolean }): number {
  return plan.filter((item) => cleared.has(roadmapSetAsideKey(item))).length;
}

/** Every item the Roadmap shows, column by column, in plan order. */
export function roadmapItems(plan: readonly PlanItem[]): PlanItem[] {
  return PLAN_PHASES.flatMap((phase) => phaseItems(plan, phase.id));
}

/** Count per column, Days 1 to 30 first. */
export function columnCounts(plan: readonly PlanItem[]): number[] {
  return PLAN_PHASES.map((phase) => phaseItems(plan, phase.id).length);
}

export type RoadmapOwners = Readonly<Record<string, Exclude<PriorityOwner, "unassigned">>>;

/** The words Priorities shows on its owner buttons. */
const OWNER_LABEL: Record<PriorityOwner, string> = {
  intofocus: "IntoFocus AI",
  client: "Client team",
  unassigned: "Not assigned",
};

/** The owner Priorities shows for the item: the owner picked there, else its default owner. */
export function roadmapOwner(item: PlanItem, owners: RoadmapOwners): string {
  // Priorities stores owners in this browser under its own id, not the set-aside key.
  const key = priorityId(item.id);
  return OWNER_LABEL[owners[key] ?? priorityFromPlan(item).defaultOwner ?? "unassigned"];
}

/** Owners from the browser's Priorities store ({ id: { owner } }), keeping only picked owners. */
export function ownersFromStore(raw: unknown): Record<string, Exclude<PriorityOwner, "unassigned">> {
  const owners: Record<string, Exclude<PriorityOwner, "unassigned">> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return owners;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const owner = value && typeof value === "object" ? (value as { owner?: unknown }).owner : value;
    if (key.length <= 120 && (owner === "intofocus" || owner === "client")) owners[key] = owner;
  }
  return owners;
}

/** "https://host" when the value is an http(s) origin, else null (the link stays relative). */
export function parseOrigin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** The dashboard link that opens the item's evidence tab on its rows, as the Open button does. */
export function evidenceHref(item: Pick<PlanItem, "open" | "evidence">, clientKey: string, defaultKey: string, origin: string | null): string {
  const params = new URLSearchParams();
  if (clientKey !== defaultKey) params.set("client", clientKey);
  params.set("spoke", item.open.spokeId);
  params.set("tab", tabSlug(item.open.tab));
  if (item.evidence) params.set("evidence", formatEvidence(item.evidence));
  return `${origin ?? ""}/dashboard?${params.toString()}`;
}

export const ROADMAP_CSV_HEADER = ["Phase", "#", "What to do", "Owner", "Finding", "Status", "Action", "Evidence", "Evidence link", "Cited pages"] as const;

/** One Roadmap row: phase, rank, task, owner, finding, status, action, evidence tab and link, cited pages. */
export function roadmapCsvRow(item: PlanItem, today: Date, owner: string, link: string): ExportRow {
  const [rank, action, finding, status, phase, evidence, pages] = fixListCells(item, today);
  return { key: item.id, cells: [phase!, rank!, item.title, owner, finding!, status!, action!, evidence!, link, pages!] };
}

function plural(count: number, one: string, many: string): string {
  return `${formatInt(count)} ${count === 1 ? one : many}`;
}

/**
 * The Roadmap file: the four provenance rows (filter, sort, as of, population), the header, then
 * every visible item column by column, as the screen shows them.
 */
export function roadmapCsv(input: {
  items: readonly PlanItem[];
  setAside: number;
  focus: string | null;
  owners: RoadmapOwners;
  origin: string | null;
  clientKey: string;
  defaultKey: string;
  today: Date;
  asOf: string;
}): string {
  const filters = [
    input.focus ? `Focus: ${input.focus}.` : null,
    input.setAside ? `${plural(input.setAside, "item", "items")} set aside or done, left out.` : null,
  ].filter((part): part is string => Boolean(part));
  const rows = input.items.map((item) =>
    roadmapCsvRow(item, input.today, roadmapOwner(item, input.owners), evidenceHref(item, input.clientKey, input.defaultKey, input.origin)),
  );
  return csvDocument([
    ...provenanceRows({
      filter: filters.length ? filters.join(" ") : "No filter.",
      sort: "Days 1 to 30, then Days 31 to 60, then Days 61 to 90; priority order within each.",
      asOf: input.asOf,
      population: `${plural(input.items.length, "plan item", "plan items")} in three phases.`,
    }),
    [...ROADMAP_CSV_HEADER],
    ...rows.map((row) => row.cells),
  ]);
}
