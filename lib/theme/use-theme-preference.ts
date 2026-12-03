"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  readStoredTheme,
  resolveThemeChoice,
  writeStoredTheme,
  type ThemeChoice,
} from "@/lib/theme/theme-preference";

const CHANGE_EVENT = "ifai-theme-change";

/** Handle a `?theme=` address value once per page load, so a later toggle is not overridden by it. */
let paramHandled = false;

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function currentChoice(fallback: ThemeChoice): ThemeChoice {
  if (!paramHandled) {
    paramHandled = true;
    return resolveThemeChoice(window.location.search, fallback);
  }
  return readStoredTheme() ?? fallback;
}

const noopSubscribe = () => () => {};

/**
 * One theme for the whole app: the viewer's last choice, shared by the dashboard, Build prompts,
 * the staff pages and Settings. `ready` is false on the server and during hydration, and pages
 * hide until it is true so a light viewer never sees one frame of dark.
 */
export function useThemePreference(defaultLight = false): {
  light: boolean;
  ready: boolean;
  setLight: (light: boolean) => void;
  toggle: () => void;
} {
  const fallback: ThemeChoice = defaultLight ? "light" : "dark";
  const choice = useSyncExternalStore(
    subscribe,
    () => currentChoice(fallback),
    () => fallback,
  );
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const light = choice === "light";
  const setLight = useCallback((next: boolean) => {
    writeStoredTheme(next ? "light" : "dark");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  const toggle = useCallback(() => setLight(currentChoice(fallback) !== "light"), [setLight, fallback]);
  return { light, ready, setLight, toggle };
}
