// node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/theme-preference.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import {
  readStoredTheme,
  resetThemeMemory,
  resolveThemeChoice,
  THEME_STORAGE_KEY,
  writeStoredTheme,
  type ThemeStorage,
} from "../lib/theme/theme-preference.ts";

/* One theme for the whole app: the viewer's last choice, remembered per browser (decision: 34.15). */

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const brokenStorage: ThemeStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

beforeEach(() => resetThemeMemory());

test("the stored choice is read and written", () => {
  const storage = memoryStorage();
  assert.equal(readStoredTheme(storage), null);
  writeStoredTheme("light", storage);
  assert.equal(storage.data[THEME_STORAGE_KEY], "light");
  assert.equal(readStoredTheme(storage), "light");
  writeStoredTheme("dark", storage);
  assert.equal(readStoredTheme(storage), "dark");
});

test("a value that is not light or dark is ignored", () => {
  resetThemeMemory();
  assert.equal(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: "purple" })), null);
});

test("with nothing chosen the page opens dark, or the caller's fallback", () => {
  const storage = memoryStorage();
  assert.equal(resolveThemeChoice("", "dark", storage), "dark");
  assert.equal(resolveThemeChoice("?client=fender", "light", storage), "light");
});

test("the stored choice wins over the fallback", () => {
  const storage = memoryStorage({ [THEME_STORAGE_KEY]: "light" });
  assert.equal(resolveThemeChoice("?client=fender", "dark", storage), "light");
});

test("a ?theme= value wins over the stored choice and is stored", () => {
  const storage = memoryStorage({ [THEME_STORAGE_KEY]: "dark" });
  assert.equal(resolveThemeChoice("?client=ledlenser&theme=light", "dark", storage), "light");
  assert.equal(storage.data[THEME_STORAGE_KEY], "light");
  assert.equal(resolveThemeChoice("?theme=dark", "light", storage), "dark");
  assert.equal(storage.data[THEME_STORAGE_KEY], "dark");
});

test("a ?theme= value that is not light or dark is ignored", () => {
  const storage = memoryStorage({ [THEME_STORAGE_KEY]: "light" });
  assert.equal(resolveThemeChoice("?theme=neon", "dark", storage), "light");
});

test("when storage throws, nothing throws and the page falls back to dark", () => {
  assert.equal(readStoredTheme(brokenStorage), null);
  assert.equal(resolveThemeChoice("", "dark", brokenStorage), "dark");
  assert.doesNotThrow(() => writeStoredTheme("light", brokenStorage));
});

test("when storage throws, the choice still holds for the rest of the session", () => {
  writeStoredTheme("light", brokenStorage);
  assert.equal(readStoredTheme(brokenStorage), "light");
  assert.equal(resolveThemeChoice("", "dark", brokenStorage), "light");
});

test("when there is no storage at all, the page opens dark", () => {
  assert.equal(resolveThemeChoice("", "dark", null), "dark");
  assert.doesNotThrow(() => writeStoredTheme("light", null));
});

/* Every page reads the one source; none reads ?theme= itself. */

const read = (path: string) => readFileSync(path, "utf8");

test("the dashboard shell takes its theme from the shared hook", () => {
  const state = read("lib/canvas-sdk/useCanvasShellState.ts");
  assert.match(state, /useThemePreference\(!iom\)/);
  assert.doesNotMatch(state, /useState\(!iom\)/);
});

test("Build prompts, Security and the estimate check follow the shared theme", () => {
  const builder = read("components/v3/battery-builder/BatteryBuilder.tsx");
  assert.match(builder, /<ThemedMain className="bb-page profile-modal-theme-canvas" lightClass="is-light">/);
  assert.doesNotMatch(builder, /get\("theme"\)/);
  assert.match(read("app/(canvas)/dashboard/security/SecurityThemeRoot.tsx"), /ThemedMain/);
  assert.match(read("app/(canvas)/dashboard/estimate-trail-check/EstimateTrailCheck.tsx"), /ThemedMain/);
});

test("the staff and settings pages follow the shared theme and no page reads ?theme= on the server", () => {
  for (const file of [
    "components/staff/StaffOnlyNotice.tsx",
    "components/staff/SitesToReviewView.tsx",
    "components/staff/ActuationRecordsView.tsx",
    "components/settings/ManageUsersView.tsx",
    "components/settings/ManageUsersNotice.tsx",
  ]) {
    assert.match(read(file), /<ThemedMain/, file);
  }
  for (const file of [
    "app/(canvas)/dashboard/battery-builder/page.tsx",
    "app/(canvas)/dashboard/sites-to-review/page.tsx",
    "app/(canvas)/dashboard/actuation-records/page.tsx",
    "app/(canvas)/dashboard/estimate-trail-check/page.tsx",
    "app/settings/users/page.tsx",
  ]) {
    assert.doesNotMatch(read(file), /params\.theme/, file);
  }
});
