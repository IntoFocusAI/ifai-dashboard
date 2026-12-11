"use client";

// Owned by the shell worker: the frame, page tabs, theme, tooltips and URL state.
import { ComboThemeContext, useComboThemeState } from "@/components/combo/combo-theme";
import { ComboOverview } from "@/components/combo/overview/ComboOverview";
import { comboNavItems, mapViewHref } from "@/components/combo/shell/combo-nav";
import { ComboSubNav } from "@/components/combo/shell/ComboSubNav";
import { ComboTopBar } from "@/components/combo/shell/ComboTopBar";
import { useComboTooltips } from "@/components/combo/shell/useComboTooltips";
import { ComboSpokePage } from "@/components/combo/spoke/ComboSpokePage";
import { OVERVIEW_VIEW, useComboRoute } from "@/components/combo/useComboRoute";
import "@/components/combo/combo-tokens.css";
import "@/components/combo/shell/combo-shell.css";
import { useStaffViewer } from "@/components/staff/useStaffViewer";
import { NodeTooltip } from "@/lib/canvas-sdk/NodeTooltip";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

export function ComboShell({ spec }: { spec: CanvasSpec }) {
  const route = useComboRoute(spec);
  const [theme, setTheme, themeReady] = useComboThemeState();
  const staff = useStaffViewer(Boolean(spec.promptBuilderHref || spec.brand.badge));
  const tooltipRef = useComboTooltips();
  const [promptsOpen, setPromptsOpen] = useState(false);
  const closePrompts = useCallback(() => setPromptsOpen(false), []);
  const searchParams = useSearchParams();
  const navItems = useMemo(() => comboNavItems(spec), [spec]);
  const mapHref = mapViewHref(searchParams.toString(), spec, route.view, route.tab);
  const light = theme === "light";

  return (
    <ComboThemeContext.Provider value={theme}>
      {/* `canvas-vars` carries the map's color tokens so map components read right here. */}
      <div
        className={`combo-root canvas-vars${light ? " light-theme" : ""}`}
        data-combo-theme={theme}
        // Hidden until the remembered theme is read, so a light viewer never sees a dark frame.
        style={{ colorScheme: theme, ...(themeReady ? {} : { visibility: "hidden" }) }}
      >
        <ComboTopBar
          spec={spec}
          theme={theme}
          onThemeChange={setTheme}
          staff={staff}
          mapHref={mapHref}
          onHome={() => route.open(OVERVIEW_VIEW)}
          onOpenPrompts={() => setPromptsOpen(true)}
          promptsOpen={promptsOpen}
        />
        <ComboSubNav items={navItems} view={route.view} onOpen={(id) => route.open(id)} />

        <div className="combo-main">
          {route.view === OVERVIEW_VIEW ? (
            <ComboOverview spec={spec} onOpen={route.open} />
          ) : (
            <ComboSpokePage
              spec={spec}
              spokeId={route.view}
              tabIdx={route.tab}
              onOpen={route.open}
              onTab={route.setTab}
            />
          )}
        </div>

        <footer className="combo-footer">
          <div className="combo-footer-inner">
            <span>
              {spec.brand.name}
              {spec.brand.badge && staff ? <span className="combo-footer-badge">{spec.brand.badge}</span> : null}
            </span>
            <a className="combo-link" href={mapHref}>
              Open this page on the map view
            </a>
          </div>
        </footer>

        <NodeTooltip ref={tooltipRef} />
        {promptsOpen && spec.promptsEditor ? spec.promptsEditor(closePrompts) : null}
      </div>
    </ComboThemeContext.Provider>
  );
}
