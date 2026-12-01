// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/pending-figure-rule.test.ts
// The rule (Worker 34.12): a pending figure uses the shared loading ring (components/v3/live/PendingFigure.tsx,
// or HeroLoadingMark inside a map bubble); never the bare word Loading.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { isPendingFigure, PENDING_FIGURE_WORD } from "../lib/pending-figure.ts";

const ROOT = join(import.meta.dirname, "..");
const SCAN_DIRS = ["components", "lib", "app"];

/** Pending-word constants. Each equals PENDING_FIGURE_WORD, so printing one prints the word. */
const CONSTANTS = ["ESTIMATE_LOADING", "BRIEFING_LOADING", "FINDABILITY_LOADING", "PENDING_FIGURE_WORD"];

/** Files that draw the ring itself; they may name the word (a default accessible label). */
const SHARED_RING_FILES = new Set([
  "components/v3/live/PendingFigure.tsx",
  "components/v3/live/LoadingMark.tsx",
  "lib/canvas-sdk/HeroLoadingMark.tsx",
]);

/** A file that uses a pending constant must send it through one of these. */
const RING_IMPORT = /\b(PendingFigure|PendingRing|HeroLoadingMark)\b/;

function walk(dir: string, out: string[] = [], exts: readonly string[] = [".tsx"]): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out, exts);
    else if (exts.some((ext) => full.endsWith(ext))) out.push(full);
  }
  return out;
}

/** Every way a TSX source can print the bare pending word as a figure. Returns one message per problem. */
export function pendingFigureViolations(file: string, source: string): string[] {
  if (SHARED_RING_FILES.has(file)) return [];
  const problems: string[] = [];
  const lines = source.split("\n");
  const usesConstant = CONSTANTS.some((name) => new RegExp(`\\b${name}\\b`).test(source.replace(/^import .*$/gm, "")));
  lines.forEach((line, index) => {
    const at = `${file}:${index + 1}`;
    const text = line.trim();
    if (text.startsWith("//") || text.startsWith("*") || text.startsWith("/*") || text.startsWith("import ")) return;
    // The word Loading appears only with the ring: as the label of LoadingMark / PendingRing, or an aria-label.
    const withRing = /<(LoadingMark|PendingRing)\b[^>]*\blabel=/.test(line) || /\baria-label=/.test(line) || /^\s*label=/.test(line);
    const printsWord = /(["'`>])\s*Loading\b[^"'`<]*(["'`<])/.test(line) || />\s*Loading\b/.test(line);
    if (printsWord && !withRing) problems.push(`${at} prints the word Loading without the loading ring: ${text}`);
    if (/still loading/i.test(line)) problems.push(`${at} says "still loading", which the dashboard never shows: ${text}`);
    for (const name of CONSTANTS) {
      if (new RegExp(`\\{\\s*${name}\\s*\\}`).test(line) && !new RegExp(`value=\\{\\s*${name}\\s*\\}`).test(line)) {
        problems.push(`${at} renders ${name} directly: ${text}`);
      }
      if (new RegExp(`\\?\\s*${name}\\s*:`).test(line) && /[{>]/.test(line) && /<|\}/.test(line)) {
        problems.push(`${at} renders ${name} in a ternary: ${text}`);
      }
    }
  });
  if (usesConstant && !RING_IMPORT.test(source)) {
    problems.push(`${file} uses a pending constant but never draws the ring (PendingFigure, PendingRing or HeroLoadingMark)`);
  }
  return problems;
}

test("no component prints the bare word Loading as a figure outside the shared loading ring", () => {
  const found: string[] = [];
  for (const dir of SCAN_DIRS) {
    for (const full of walk(join(ROOT, dir))) {
      const file = relative(ROOT, full).split("\\").join("/");
      found.push(...pendingFigureViolations(file, readFileSync(full, "utf8")));
    }
  }
  assert.deepEqual(found, [], `A pending figure uses components/v3/live/PendingFigure.tsx:\n${found.join("\n")}`);
});

test("no on-screen string says still loading (TS and TSX; comments are not on screen)", () => {
  const found: string[] = [];
  for (const dir of SCAN_DIRS) {
    for (const full of walk(join(ROOT, dir), [], [".ts", ".tsx"])) {
      const file = relative(ROOT, full).split("\\").join("/");
      readFileSync(full, "utf8")
        .split("\n")
        .forEach((line, index) => {
          const text = line.trim();
          if (text.startsWith("//") || text.startsWith("*") || text.startsWith("/*")) return;
          if (/still loading/i.test(line)) found.push(`${file}:${index + 1} ${text}`);
        });
    }
  }
  assert.deepEqual(found, [], `Remove "still loading" from the screen:\n${found.join("\n")}`);
});

test("the rule catches each way of printing the word", () => {
  const bad = [
    'export const A = () => <span>{ESTIMATE_LOADING}</span>;',
    'export const B = () => <td>{item.loading ? BRIEFING_LOADING : percent}</td>;',
    'export const C = () => <strong>Loading</strong>;',
    'export const D = () => <p>{ok ? value : "Loading"}</p>;',
    "export const E = () => <p>Loading price matches…</p>;",
    'export const F = { detail: "The read is still loading." };',
  ];
  for (const source of bad) assert.notDeepEqual(pendingFigureViolations("components/x/Bad.tsx", source), [], source);
});

test("the rule lets the shared ring, aria-labels, and sentences through", () => {
  const good = [
    'import { PendingFigure } from "@/components/v3/live/PendingFigure";\nexport const A = () => <PendingFigure value={ESTIMATE_LOADING} />;',
    'export const B = () => <LoadingMark label="Loading listings" />;',
    '<p><LoadingMark label="Loading price matches…" /></p>',
  ];
  for (const source of good) assert.deepEqual(pendingFigureViolations("components/x/Good.tsx", source), [], source);
});

test("a pending value is recognised, a settled or unavailable one is not", () => {
  assert.equal(PENDING_FIGURE_WORD, "Loading");
  assert.equal(isPendingFigure("Loading"), true);
  assert.equal(isPendingFigure(" Loading run "), true);
  assert.equal(isPendingFigure("61.2%"), false);
  assert.equal(isPendingFigure("Not available*"), false);
  assert.equal(isPendingFigure("Unavailable"), false);
  assert.equal(isPendingFigure(null), false);
});
