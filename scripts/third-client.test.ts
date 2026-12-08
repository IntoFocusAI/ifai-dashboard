// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/third-client.test.ts
/* X-35: adding a client takes a settings file and a logo, with no code change. Copies the repo's
   client folders to a temporary root, drops in the third test client, Durvet
   (e2e/fixtures/clients/durvet.json, no data), as data/clients/durvet.json, and checks that the
   generated import lists (scripts/gen-client-files.mjs, run before dev, build and test) pick it up
   and that the client list accepts it. The screens themselves are checked by the parity e2e
   (e2e/client-parity.spec.ts). */
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildClientRegistry } from "@/lib/client";
import { generateClientFiles } from "./gen-client-files.mjs";

const FIXTURE = "e2e/fixtures/clients/durvet.json";

test("X-35: the generated import lists in the repo are current", () => {
  for (const [path, text] of generateClientFiles(`${process.cwd()}/`)) {
    assert.equal(readFileSync(path, "utf8"), text, `${path} is out of date: run node scripts/gen-client-files.mjs`);
  }
});

test("X-35: a third client's settings file is registered with no code change", () => {
  const root = mkdtempSync(join(tmpdir(), "x35-"));
  try {
    for (const dir of ["data/clients", "data/amazon-type-rules", "data/reference"]) cpSync(dir, join(root, dir), { recursive: true });
    writeFileSync(join(root, "data/clients/durvet.json"), readFileSync(FIXTURE, "utf8"));

    const out = Object.fromEntries(generateClientFiles(`${root}/`));
    const registry = out["lib/client/registry-files.ts"]!;
    assert.match(registry, /import f_durvet from "\.\.\/\.\.\/data\/clients\/durvet\.json"/);
    const order = [...registry.matchAll(/source: "data\/clients\/(\w+)\.json"/g)].map((m) => m[1]);
    assert.deepEqual(order, ["fender", "durvet", "ledlenser"], "default client first, then by file name");

    // The registered files pass the same checks the server runs on start.
    const files = order.map((key) => ({
      source: `data/clients/${key}.json`,
      raw: JSON.parse(readFileSync(join(root, `data/clients/${key}.json`), "utf8")),
    }));
    const clients = buildClientRegistry(files);
    assert.deepEqual(clients.map((c) => c.client_key), ["fender", "durvet", "ledlenser"]);
    const durvet = clients.find((c) => c.client_key === "durvet")!;
    assert.equal(durvet.display_name, "Durvet");
    assert.equal(durvet.vertical, "animal_health");

    // A client with no rule file and a vertical with no reference list need no entry either.
    assert.doesNotMatch(out["lib/findability/amazon-type-rule-files.ts"]!, /durvet/);
    assert.doesNotMatch(out["lib/ai-search/reference-files.ts"]!, /animal_health/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("X-35: a client with no published run settles its source runs instead of loading forever", async () => {
  const { sourceRunsRead } = await import("@/lib/fender-canvas/roadmap-plan-read");
  const base = { ids: null, live: true, catalogFailed: false, prior: [] };
  assert.deepEqual(sourceRunsRead({ ...base, current: { phase: "loading" } }), { phase: "loading" });
  assert.deepEqual(sourceRunsRead({ ...base, current: { phase: "no-run" } }), { phase: "ready", snapshots: [], failed: 0 });
  assert.deepEqual(sourceRunsRead({ ...base, current: { phase: "error", message: "x" } }), { phase: "ready", snapshots: [], failed: 1 });
});
