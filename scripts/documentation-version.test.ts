// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/documentation-version.test.ts
/* X-26: the header badge shows the documentation version. It drifted to 25.20 for three PMs while
   the FDD and TDD moved on, so this test holds the badge to the first line of both READMEs.
   X-20 (Brian Magazu, 3 Dec 2026): PR 338 found the TDD's Version and Companion fields still at
   24.4 and 23.1 while its first line said 34.15, so the fields under the title are held too. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function readmeVersion(path: string): string {
  const first = read(path).split("\n", 1)[0]!;
  const match = /^\*\*Documentation version: (\d+\.\d+)\*\*$/.exec(first.trim());
  assert.ok(match, `${path} must start with "**Documentation version: N.M**", found "${first}"`);
  return match[1]!;
}

/** The version in a "| Field | value |" row of a README's title table. */
function tableVersion(path: string, field: string, prefix = ""): string {
  const line = read(path)
    .split("\n")
    .find((l) => l.startsWith(`| ${field} |`));
  assert.ok(line, `${path} has no "| ${field} |" row`);
  const match = new RegExp(`^\\| ${field} \\| ${prefix}(\\d+\\.\\d+)\\b`).exec(line);
  assert.ok(match, `${path} "${field}" row must start with "${prefix}N.M", found "${line.slice(0, 120)}"`);
  return match[1]!;
}

test("X-26: the header badge equals the FDD and TDD documentation version", () => {
  const match = /export const DOCUMENTATION_VERSION = "([^"]+)";/.exec(read("lib/fender-canvas/build-canvas-spec.tsx"));
  assert.ok(match, "DOCUMENTATION_VERSION not found in lib/fender-canvas/build-canvas-spec.tsx");
  const badge = match[1];
  assert.equal(badge, readmeVersion("docs/fdd/README.md"), "badge and docs/fdd/README.md differ");
  assert.equal(badge, readmeVersion("docs/tdd/README.md"), "badge and docs/tdd/README.md differ");
});

test("X-20: the TDD's Version and Companion fields do not lag the FDD", () => {
  const fdd = readmeVersion("docs/fdd/README.md");
  assert.equal(tableVersion("docs/fdd/README.md", "Version"), fdd, "docs/fdd/README.md Version field lags its first line");
  assert.equal(tableVersion("docs/tdd/README.md", "Version"), fdd, "docs/tdd/README.md Version field lags the FDD");
  assert.equal(
    tableVersion("docs/tdd/README.md", "Companion", "Functional Design Document "),
    fdd,
    "docs/tdd/README.md Companion field names an older FDD version",
  );
});
