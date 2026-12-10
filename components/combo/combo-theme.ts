"use client";

// CONTRACT — the shell provides the value; every Combo page reads it with useComboTheme().
import { createContext, useCallback, useContext } from "react";
import { useThemePreference } from "@/lib/theme/use-theme-preference";

export type ComboTheme = "dark" | "light";

export const ComboThemeContext = createContext<ComboTheme>("dark");

export function useComboTheme(): ComboTheme {
  return useContext(ComboThemeContext);
}

/**
 * The shell's theme: the viewer's one remembered theme, shared with the map, Build prompts, the
 * staff pages and Settings (Worker 34.15). A `?theme=` address still wins once per page load.
 * Dark is the default, as on the map. `ready` is false until the choice is read.
 */
export function useComboThemeState(): [ComboTheme, (next: ComboTheme) => void, boolean] {
  const { light, ready, setLight } = useThemePreference(false);
  const setTheme = useCallback((next: ComboTheme) => setLight(next === "light"), [setLight]);
  return [light ? "light" : "dark", setTheme, ready];
}
