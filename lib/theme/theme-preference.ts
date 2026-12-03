/**
 * The viewer's light or dark choice, remembered in this browser. A per-viewer convenience: every
 * storage read and write is guarded, and when storage is unavailable the choice lasts for the
 * page session only and the app falls back to dark.
 */

export const THEME_STORAGE_KEY = "ifai-theme";
export const THEME_PARAM = "theme";

export type ThemeChoice = "light" | "dark";

export type ThemeStorage = Pick<Storage, "getItem" | "setItem">;

/** Last choice when storage is unavailable, so a page-to-page visit in one session still agrees. */
let memoryChoice: ThemeChoice | null = null;

export function parseThemeChoice(value: unknown): ThemeChoice | null {
  return value === "light" || value === "dark" ? value : null;
}

function defaultStorage(): ThemeStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored choice, or null when nothing was chosen or storage cannot be read. */
export function readStoredTheme(storage: ThemeStorage | null = defaultStorage()): ThemeChoice | null {
  try {
    const stored = parseThemeChoice(storage?.getItem(THEME_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    /* storage blocked: use the in-memory choice */
  }
  return memoryChoice;
}

export function writeStoredTheme(choice: ThemeChoice, storage: ThemeStorage | null = defaultStorage()): void {
  memoryChoice = choice;
  try {
    storage?.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    /* storage blocked: the in-memory choice still holds for this session */
  }
}

/**
 * The choice the page opens with. A `?theme=` value in the address wins and is stored, so an older
 * link that carries it still works; otherwise the stored choice; otherwise `fallback`.
 */
export function resolveThemeChoice(
  search: string,
  fallback: ThemeChoice = "dark",
  storage: ThemeStorage | null = defaultStorage(),
): ThemeChoice {
  const fromParam = parseThemeChoice(new URLSearchParams(search).get(THEME_PARAM));
  if (fromParam) {
    writeStoredTheme(fromParam, storage);
    return fromParam;
  }
  return readStoredTheme(storage) ?? fallback;
}

/** Test hook: forget the in-memory choice. */
export function resetThemeMemory(): void {
  memoryChoice = null;
}
