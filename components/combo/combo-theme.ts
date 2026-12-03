"use client";

// CONTRACT — the shell provides the value; every Combo page reads it with useComboTheme().
import { useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

export type ComboTheme = "dark" | "light";

export const ComboThemeContext = createContext<ComboTheme>("dark");

export function useComboTheme(): ComboTheme {
  return useContext(ComboThemeContext);
}

/**
 * The theme is carried the way the other dashboard pages carry it: `?theme=light` in the URL
 * (Manage users, Security, Sites to review and the account menu links all read and write it),
 * plus this browser's last choice so a fresh visit keeps it. Dark is the default, as on the map.
 */
export const THEME_PARAM = "theme";
const STORE_KEY = "ifai:dashboard-theme";

const listeners = new Set<() => void>();

function readStored(): ComboTheme | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw === "light" || raw === "dark" ? raw : null;
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function parseTheme(value: string | null): ComboTheme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** The shell's theme state: URL first, then this browser's last choice, then dark. */
export function useComboThemeState(): [ComboTheme, (next: ComboTheme) => void] {
  const searchParams = useSearchParams();
  const fromUrl = parseTheme(searchParams.get(THEME_PARAM));
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  const theme: ComboTheme = fromUrl ?? stored ?? "dark";

  const setTheme = useCallback((next: ComboTheme) => {
    try {
      window.localStorage.setItem(STORE_KEY, next);
    } catch {
      /* blocked storage: the URL still carries the choice */
    }
    const params = new URLSearchParams(window.location.search);
    if (next === "light") params.set(THEME_PARAM, "light");
    else params.delete(THEME_PARAM);
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    for (const listener of listeners) listener();
  }, []);

  return [theme, setTheme];
}
