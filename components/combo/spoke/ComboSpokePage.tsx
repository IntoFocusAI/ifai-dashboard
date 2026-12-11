"use client";

import "@/lib/canvas-sdk/canvas-sdk.css";
import "@/lib/canvas-sdk/iom-theme.css";
import "@/components/combo/spoke/spoke.css";
import { useEffect } from "react";
import { useComboTheme } from "@/components/combo/combo-theme";
import { SpokeBody } from "@/components/combo/spoke/SpokeBody";
import { ComboStory, storyIdForSpoke } from "@/components/combo/story/ComboStory";
import { SpokeTabs } from "@/components/combo/spoke/SpokeTabs";
import { panelStorageKey } from "@/components/combo/spoke/spoke-slots";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";

export type ComboSpokePageProps = {
  spec: CanvasSpec;
  spokeId: string;
  tabIdx: number;
  onOpen: (spokeId: string, subTab?: string) => void;
  onTab: (idx: number) => void;
};

const OVERVIEW = "overview";

/**
 * One spoke as a page: header, the spoke's ST-01 story (as the map's column shows it), underline tabs, the tab body in a
 * card, and a "Next" footer. The body is the canvas panel's own content (`spoke.render(tab)`).
 *
 * Wrapper classes: `ifai-canvas theme-iom` give the panel content its tokens and scoped rules,
 * `panel-expanded` its wide-panel grids, and `light-theme` follows the Combo theme. spoke.css
 * undoes the canvas root's full-screen box (height, overflow) and maps surfaces onto Combo tokens.
 */
export function ComboSpokePage({ spec, spokeId, tabIdx, onOpen, onTab }: ComboSpokePageProps) {
  const theme = useComboTheme();
  const spoke = spec.spokes[spokeId];
  const tabCount = spoke?.tabs.length ?? 0;
  const active = tabCount ? Math.min(Math.max(0, tabIdx), tabCount - 1) : 0;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [spokeId]);

  const wrapper = `combo-page combo-spoke ifai-canvas theme-iom panel-expanded${theme === "light" ? " light-theme" : ""}`;

  if (!spoke) {
    return (
      <main className={wrapper}>
        <p className="combo-spoke-missing">
          This page is not in this Dashboard.{" "}
          <button type="button" className="combo-link" onClick={() => onOpen(OVERVIEW)}>
            Back to This week
          </button>
        </p>
      </main>
    );
  }

  const navLabel = spoke.navLabel ?? spoke.title;
  const tabName = spoke.tabs[active] ?? "";
  const storyId = storyIdForSpoke(spec, spokeId);
  const next = spoke.next && spoke.next !== spokeId ? spec.spokes[spoke.next] : null;
  const desc = spoke.descSlot ?? (spoke.desc?.trim() ? spoke.desc : null);

  return (
    <main className={wrapper} data-combo-spoke={spokeId}>
      <nav className="combo-spoke-crumb" aria-label="Location">
        <button type="button" className="combo-link" onClick={() => onOpen(OVERVIEW)}>
          This week
        </button>
        <span aria-hidden="true">›</span>
        <span>{navLabel}</span>
        {tabName ? (
          <>
            <span aria-hidden="true">›</span>
            <span className="combo-spoke-crumb-here" aria-current="page">
              {tabName}
            </span>
          </>
        ) : null}
      </nav>

      <header className="combo-spoke-head">
        {spoke.badge ? <span className="combo-eyebrow combo-spoke-badge">{spoke.badge}</span> : null}
        <h1 className="combo-h1">{spoke.title}</h1>
        {desc ? <div className="combo-spoke-desc">{desc}</div> : null}
        {spoke.headerAccessory ? <div className="combo-spoke-accessory">{spoke.headerAccessory}</div> : null}
      </header>

      {storyId ? <ComboStory spec={spec} storyId={storyId} onOpen={onOpen} className="combo-card combo-spoke-story" /> : null}

      <SpokeTabs spokeId={spokeId} tabs={spoke.tabs} newTabs={spoke.newTabs} active={active} onTab={onTab} />

      <SpokeBody
        key={`${spokeId}:${active}`}
        body={spoke.render(active)}
        spokeId={spokeId}
        tabIdx={active}
        tabName={tabName}
        storageKey={panelStorageKey(spec)}
        glossary={spec.glossary}
        onOpen={onOpen}
      />

      <footer className="combo-spoke-foot">
        <button type="button" className="combo-link" onClick={() => onOpen(OVERVIEW)}>
          ← Back to This week
        </button>
        {next && spoke.next ? (
          <button type="button" className="combo-btn" onClick={() => onOpen(spoke.next as string)}>
            Next: {next.navLabel ?? next.title} →
          </button>
        ) : null}
      </footer>
    </main>
  );
}
