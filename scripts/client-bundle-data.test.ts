// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/client-bundle-data.test.ts
/* X-16 (30 Nov 2026): no client's identifying data ships in browser JavaScript to a viewer who may
   not open that client. Walks every import reachable from a "use client" file (type-only imports
   and "use server" boundaries excluded) and fails when one reaches a module that holds a client's
   data. Those modules reach the browser only through the server: the dashboard layout's seed, a
   server action, or a server page's props. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const SOURCE_DIRS = ["app", "components", "lib"];

/** Modules that hold one client's data. Browser code must not import them, directly or not. */
const SERVER_ONLY = [
  "lib/client/registry-files.ts",
  "lib/ai-search/reference-files.ts",
  "lib/ai-search/history-fixtures.ts",
  "lib/ai-search/stored-run-copy.ts",
  "lib/ai-search/stored-run-copy-data.ts",
  // lib/battery-builder/presets.ts left this list with A-08 (7 Dec 2026): its presets are generic,
  // with no client wording (scripts/battery-builder.test.ts checks), so the builder imports it.
  "e2e/estimate-trail-fixtures.ts",
  "lib/findability/amazon-type-rule-files.ts",
];

/** JSON folders whose files hold one client's data (or name client brands). Browser code must not import them. */
const SERVER_ONLY_JSON = [/^data\/clients\//, /^data\/amazon-type-rules\//, /^data\/reference\/(?!all-verticals\.json$)/];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(relative(ROOT, p));
  }
  return out;
}

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = spec.slice(2);
  else if (spec.startsWith(".")) base = join(dirname(from), spec);
  else if (spec === "#client-files") return null; // browser condition: registry-files.browser.ts
  else if (spec === "#reference-files") return null; // browser condition: reference-files.browser.ts
  else if (spec === "#amazon-type-rules") return null; // browser condition: amazon-type-rule-files.browser.ts
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(join(ROOT, candidate)) && statSync(join(ROOT, candidate)).isFile()) return candidate;
  }
  return null;
}

function directive(code: string): string | null {
  const m = code.match(/^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["'](use client|use server)["']/);
  return m ? m[1] : null;
}

function valueImports(file: string): string[] {
  const code = readFileSync(join(ROOT, file), "utf8");
  const out: string[] = [];
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']+)["']/gm)) {
    if (m[2]) continue; // import type / export type
    const names = m[3];
    if (/^\{[^}]*\}$/.test(names.trim()) && names.replace(/[{}]/g, "").split(",").every((n) => !n.trim() || /^type\s/.test(n.trim()))) continue;
    out.push(m[4]);
  }
  for (const m of code.matchAll(/^\s*import\s+["']([^"']+)["']/gm)) out.push(m[1]);
  for (const m of code.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

test("no browser code reaches a module that holds a client's data (X-16)", () => {
  const files = SOURCE_DIRS.flatMap((d) => walk(join(ROOT, d)));
  const entries = files.filter((f) => directive(readFileSync(join(ROOT, f), "utf8")) === "use client");
  assert.ok(entries.length > 20, "found the client components");
  const seen = new Map<string, string>(); // file -> the file that imported it
  const queue = [...entries];
  for (const e of entries) seen.set(e, "(use client)");
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const spec of valueImports(file)) {
      const target = resolveImport(file, spec);
      if (!target || seen.has(target)) continue;
      if (target.endsWith(".json")) {
        seen.set(target, file);
        continue;
      }
      // A server action file reaches the browser as a reference, not its code.
      if (directive(readFileSync(join(ROOT, target), "utf8")) === "use server") continue;
      seen.set(target, file);
      queue.push(target);
    }
  }
  const badJson = [...seen.keys()].filter((f) => f.endsWith(".json") && SERVER_ONLY_JSON.some((re) => re.test(f)));
  for (const bad of [...SERVER_ONLY, ...badJson]) {
    if (!seen.has(bad)) continue;
    const chain = [bad];
    let at = bad;
    while (seen.get(at) && seen.get(at) !== "(use client)") {
      at = seen.get(at)!;
      chain.push(at);
    }
    assert.fail(`${bad} reaches the browser: ${chain.reverse().join(" -> ")}`);
  }
});

test("the client settings files and reference lists hold the per-client data the code no longer does", () => {
  for (const file of ["lib/ai-search/prompt-battery.ts", "lib/ai-search/stored-question-roles.ts", "lib/fender-canvas/consensus-scores.ts"]) {
    const code = readFileSync(join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /Stratocaster|Ledlenser H7R|Austin Bazaar|GearTree/, file);
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { imports: Record<string, { browser: string }> };
  for (const key of ["#client-files", "#reference-files", "#amazon-type-rules"]) {
    const browserFile = readFileSync(join(ROOT, pkg.imports[key].browser), "utf8");
    assert.doesNotMatch(browserFile, /import .* from/, `${key} browser file imports nothing`);
  }
});
