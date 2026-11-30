import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { tabSlug } from "@/lib/canvas-sdk/canvas-url-state";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";

export type ComboNavItem = { id: string; label: string };

/** The canvas's first spoke: the hub, which starts the map's left-to-right `next` chain. */
const FIRST_SPOKE = "hub";

/**
 * Spoke pages in the map's left-to-right order: start at the hub and follow each spoke's
 * `next` until the chain loops; any spoke the chain misses goes last, in spec order.
 *
 * The hub ("Summary") stays as its own page. It is not a copy of the overview: its tabs are the
 * Briefing, the Performance scores (only reachable there) and the Opportunity estimate.
 */
export function comboNavItems(spec: CanvasSpec): ComboNavItem[] {
  const ids = Object.keys(spec.spokes);
  const order: string[] = [];
  let current: string | undefined = ids.includes(FIRST_SPOKE) ? FIRST_SPOKE : ids[0];
  while (current && spec.spokes[current] && !order.includes(current)) {
    order.push(current);
    current = spec.spokes[current].next;
  }
  for (const id of ids) if (!order.includes(id)) order.push(id);
  return order.map((id) => ({ id, label: spec.spokes[id].navLabel ?? spec.spokes[id].title }));
}

/** Combo-only keys; everything else in the URL (client, theme, ai-history, next) is kept. */
export const VIEW_PARAM = "view";
export const TAB_PARAM = "tab";

/**
 * The same place on the map: `/dashboard?spoke=<id>&tab=<slug>`, keeping the client, theme and
 * every other parameter the Combo URL carries.
 */
export function mapViewHref(search: string, spec: CanvasSpec, view: string, tab: number): string {
  const params = new URLSearchParams(search);
  params.delete(VIEW_PARAM);
  params.delete(TAB_PARAM);
  const spoke = spec.spokes[view];
  if (spoke) {
    params.set("spoke", view);
    const label = spoke.tabs[tab];
    if (label && tab > 0) params.set("tab", tabSlug(label));
  }
  const query = params.toString();
  return `${DASHBOARD_PATH}${query ? `?${query}` : ""}`;
}
