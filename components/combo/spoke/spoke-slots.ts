import type { CanvasSpec, HubSlotFeed } from "@/lib/canvas-sdk/types";

/**
 * The hub-slot feed for a spoke. Feeds are keyed by map bubble id ("spoke-retail"), so the
 * bubble whose `spokeId` is this spoke wins; otherwise the feed whose first (gap) slot opens it.
 */
export function feedForSpoke(spec: CanvasSpec, spokeId: string): HubSlotFeed | null {
  const feeds = spec.hubSlots;
  if (!feeds) return null;
  const node = spec.nodes?.find((entry) => entry.spokeId === spokeId && feeds[entry.id]);
  if (node) return feeds[node.id];
  return Object.values(feeds).find((feed) => feed.slots[0]?.spokeId === spokeId) ?? null;
}

/** Same rule as the canvas (useCanvasShellNav): the first tab whose name contains `subTab`. */
export function tabIndexFor(tabs: string[], subTab?: string): number {
  if (!subTab) return 0;
  const found = tabs.findIndex((tab) => tab.toLowerCase().includes(subTab.toLowerCase()));
  return found >= 0 ? found : 0;
}

/** Same key the canvas uses, so stars and collapsed explainers carry over between layouts. */
export function panelStorageKey(spec: CanvasSpec): string {
  return `${spec.commandCenter?.storageKey ?? "ifai"}:panel`;
}
