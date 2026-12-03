"use client";

import { UserMenuDropdown } from "@/components/auth/UserMenuDropdown";
import type { ComboTheme } from "@/components/combo/combo-theme";
import { isStaffViewer } from "@/components/staff/staff-check";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { Map as MapIcon, MessageSquareText, Moon, Sun, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = {
  spec: CanvasSpec;
  theme: ComboTheme;
  onThemeChange: (next: ComboTheme) => void;
  mapHref: string;
  onHome: () => void;
  onOpenPrompts: () => void;
  promptsOpen: boolean;
};

/** Build prompts is for IntoFocus staff only (decision 99), as on the map header. The page checks again. */
function useStaffOnly(enabled: boolean): boolean {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void isStaffViewer().then((value) => {
      if (live) setStaff(value);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return enabled && staff;
}

/**
 * The global frame: logo and product name, the client switcher and data date (`headerSlot`),
 * the map header's backed actions (Prompts, Build prompts), Map view, theme, and the account menu.
 */
export function ComboTopBar({ spec, theme, onThemeChange, mapHref, onHome, onOpenPrompts, promptsOpen }: Props) {
  const router = useRouter();
  const showBuilder = useStaffOnly(Boolean(spec.promptBuilderHref));
  const light = theme === "light";
  const menu = spec.userMenu;
  const email = menu?.email ?? spec.userEmail;

  return (
    <header className="combo-topbar">
      <div className="combo-topbar-inner">
        <button type="button" className="combo-brand" onClick={onHome} aria-label="This week: back to the overview">
          {/* eslint-disable-next-line @next/next/no-img-element -- same small static logo the map header uses */}
          <img src={spec.brand.logoSrc ?? "/icon.png"} alt="" aria-hidden className="combo-brand-logo" />
          <span className="combo-brand-text">
            <span className="combo-brand-name">{spec.brand.name}</span>
            {spec.brand.subtitle ? <span className="combo-brand-sub">{spec.brand.subtitle}</span> : null}
          </span>
          {spec.brand.badge ? <span className="combo-brand-badge">{spec.brand.badge}</span> : null}
        </button>

        <div className="combo-topbar-slot">{spec.headerSlot}</div>

        <div className="combo-topbar-actions">
          {spec.promptsEditor ? (
            <button
              type="button"
              className={`combo-btn combo-btn-quiet${promptsOpen ? " is-active" : ""}`}
              onClick={onOpenPrompts}
              aria-label="Prompts"
            >
              <MessageSquareText size={14} aria-hidden />
              <span>Prompts</span>
            </button>
          ) : null}
          {spec.promptBuilderHref && showBuilder ? (
            <a
              className="combo-btn combo-btn-quiet"
              href={spec.promptBuilderHref}
              onClick={(e) => {
                // Keep the client and theme from the current URL, as the map header does.
                e.preventDefault();
                router.push(`${spec.promptBuilderHref}${window.location.search}`);
              }}
              aria-label="Build prompts: new AI-Search prompts from shopper details"
            >
              <Wand2 size={14} aria-hidden />
              <span>Build prompts</span>
            </a>
          ) : null}
          <a className="combo-btn combo-btn-quiet" href={mapHref} aria-label="Map view: open this page on the map">
            <MapIcon size={14} aria-hidden />
            <span>Map view</span>
          </a>
          <button
            type="button"
            className="combo-btn combo-btn-quiet combo-btn-icon"
            onClick={() => onThemeChange(light ? "dark" : "light")}
            aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
            title={light ? "Switch to dark mode" : "Switch to light mode"}
          >
            {light ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
          </button>
          {email ? (
            <div className={`combo-account${light ? " is-light" : ""}`}>
              <UserMenuDropdown
                email={email}
                displayName={menu?.displayName}
                avatarUrl={menu?.avatarUrl}
                organizationName={menu?.organizationName}
                roleLabel={menu?.roleLabel}
                organizations={menu?.organizations}
                activeOrganizationId={menu?.activeOrganizationId}
                canManageUsers={menu?.canManageUsers}
                variant="canvas"
                lightTheme={light}
              />
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
