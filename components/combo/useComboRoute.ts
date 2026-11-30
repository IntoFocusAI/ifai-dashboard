"use client";

// Owned by the shell worker. Keep the exported names and types: the pages code against them.
import { TAB_PARAM, VIEW_PARAM } from "@/components/combo/shell/combo-nav";
import { tabIndexFromSlug } from "@/lib/canvas-sdk/canvas-url-state";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

export const OVERVIEW_VIEW = "overview";

export type ComboRoute = {
  /** "overview" or a key of spec.spokes. */
  view: string;
  /** Active tab index on a spoke page. 0 on the overview. */
  tab: number;
  /** Go to a spoke (optionally a tab whose name contains `subTab`), or the overview when spokeId is "overview". */
  open: (spokeId: string, subTab?: string) => void;
  setTab: (idx: number) => void;
};

/** First tab whose name contains `subTab` (case-insensitive), else its slug match, else 0. */
function resolveSubTab(tabs: string[], subTab?: string): number {
  if (!subTab) return 0;
  const needle = subTab.trim().toLowerCase();
  const contains = tabs.findIndex((tab) => tab.toLowerCase().includes(needle));
  return contains >= 0 ? contains : tabIndexFromSlug(tabs, needle);
}

function readRoute(params: URLSearchParams, spec: CanvasSpec): { view: string; tab: number } {
  // `?view=` is the Combo key; `?spoke=` is the map's, so a pasted map link opens the same page.
  const view = params.get(VIEW_PARAM) ?? params.get("spoke");
  const spoke = view ? spec.spokes[view] : undefined;
  if (!view || !spoke) return { view: OVERVIEW_VIEW, tab: 0 };
  const raw = params.get(TAB_PARAM);
  if (raw == null) return { view, tab: 0 };
  const index = /^\d+$/.test(raw) ? Number(raw) : tabIndexFromSlug(spoke.tabs, raw);
  return { view, tab: index >= 0 && index < spoke.tabs.length ? index : 0 };
}

function writeRoute(view: string, tab: number, mode: "push" | "replace") {
  const params = new URLSearchParams(window.location.search);
  params.delete("spoke");
  if (view === OVERVIEW_VIEW) {
    params.delete(VIEW_PARAM);
    params.delete(TAB_PARAM);
  } else {
    params.set(VIEW_PARAM, view);
    if (tab > 0) params.set(TAB_PARAM, String(tab));
    else params.delete(TAB_PARAM);
  }
  const query = params.toString();
  const href = `${window.location.pathname}${query ? `?${query}` : ""}`;
  if (href === `${window.location.pathname}${window.location.search}`) return;
  // Next.js syncs useSearchParams with the native History API (no server round trip).
  if (mode === "push") window.history.pushState(null, "", href);
  else window.history.replaceState(null, "", href);
}

/**
 * Combo URL state: `?view=<spokeId>&tab=<idx>`. Changing page pushes a history entry so Back
 * returns to the previous page; changing tab within a page replaces it. An unknown view reads
 * as the overview.
 */
export function useComboRoute(spec: CanvasSpec): ComboRoute {
  const searchParams = useSearchParams();
  const { view, tab } = readRoute(new URLSearchParams(searchParams.toString()), spec);

  const open = useCallback(
    (spokeId: string, subTab?: string) => {
      const spoke = spec.spokes[spokeId];
      if (spokeId === OVERVIEW_VIEW || !spoke) writeRoute(OVERVIEW_VIEW, 0, "push");
      else writeRoute(spokeId, resolveSubTab(spoke.tabs, subTab), "push");
      window.scrollTo({ top: 0, behavior: "instant" });
    },
    [spec],
  );

  const setTab = useCallback(
    (idx: number) => {
      if (view === OVERVIEW_VIEW) return;
      const count = spec.spokes[view]?.tabs.length ?? 0;
      writeRoute(view, idx >= 0 && idx < count ? idx : 0, "replace");
    },
    [spec, view],
  );

  return { view, tab, open, setTab };
}
