// node --experimental-strip-types --test scripts/header-height-latch.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

/* X-36 round 3b (Brian Magazu, 8 Dec 2026): useCanvasShellFrame writes the header's measured height
   into --canvas-header-height, and every panel starts at that height. When the header also took its
   min-height from the same variable, a header that wrapped once (a narrow window) kept its taller
   height after the window widened, leaving an empty band above every panel. */
test("the header's floor does not read the measured header height", () => {
  const frame = read("lib/canvas-sdk/useCanvasShellFrame.ts");
  assert.match(frame, /setProperty\("--canvas-header-height", `\$\{header\.offsetHeight\}px`\)/);
  for (const path of ["lib/canvas-sdk/canvas-sdk.css", "lib/canvas-sdk/iom-theme.css"]) {
    const css = read(path);
    const headerRules = [...css.matchAll(/\.top-header\s*\{[^}]*\}/g)].map((match) => match[0]);
    assert.ok(headerRules.length > 0, path);
    for (const rule of headerRules) {
      assert.doesNotMatch(rule, /min-height:\s*var\(--canvas-header-height/, `${path}: ${rule}`);
    }
  }
  assert.match(read("lib/canvas-sdk/canvas-sdk.css"), /--canvas-header-min-height:\s*64px/);
  // Panels still start under the header's real height.
  assert.match(read("lib/canvas-sdk/canvas-sdk.css"), /\.drilldown-panel \{[^}]*top:\s*var\(--canvas-header-height\)/);
});
