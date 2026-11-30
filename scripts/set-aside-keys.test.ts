// node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/set-aside-keys.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { priorityId } from "../lib/fender-canvas/command-center-from-live.ts";
import { queueItemKey } from "../lib/set-aside/keys.ts";

/* Brian, 30 Nov 2026: every to-do can be set aside or marked done. The Priorities check
   (command_center_queue) accepts keys of ^[a-z0-9-]{2,60}$ only, so every Priorities id goes
   through queueItemKey. */

const PATTERN = /^[a-z0-9-]{2,60}$/;

/** Every id family the plan can put on Priorities (roadmap-plan, -signals, -own-pages, -focus, -actuation), with the data-dependent parts of each client. */
const CLIENT_PARTS = {
  fender: { rivals: ["Acoustic Guitars", "Electric Guitars", "Bass Guitars"], domains: ["reddit.com", "www.guitarworld.com", "www.thegearpage.net/board/index.php?forums/electric-guitars.5/"], engines: ["chatgpt", "gemini", "perplexity", "google_ai_overview"] },
  ledlenser: { rivals: ["Headlamps", "Flashlights", "Work Lights & Lanterns"], domains: ["www.outdoorgearlab.com", "www.reddit.com", "www.some-very-long-community-domain-name.example.com/with/a/long/path/to/a/page"], engines: ["chatgpt", "claude", "gemini"] },
} as const;

const FIXED = [
  "finding:buy_box", "finding:map_leakage", "finding:exact_official_product", "finding:suppressed_listings", "finding:unnested_bundles",
  "signal:out_of_stock", "signal:missing_specs", "signal:fact_contradictions", "estimate:aplus", "own:pages", "own:wording", "focus:site", "focus:window",
  "actuation:P1:confirm", "actuation:P2:confirm", "actuation:P1:renew", "actuation:P2:renew", "actuation:E2:activity", "actuation:E3:activity",
  "schema-coverage", "aplus-tables",
];

function idsFor(client: keyof typeof CLIENT_PARTS): string[] {
  const parts = CLIENT_PARTS[client];
  return [
    ...FIXED,
    ...parts.rivals.map((r) => `signal:rival:${r}`),
    ...parts.domains.map((d) => `source:${d}`),
    ...parts.domains.map((d) => `focus:site:${d}`),
    ...parts.engines.map((e) => `focus:engine:${e}`),
    ...["T1", "T2", "T3"].map((t) => `focus:questions:${t}`),
  ];
}

for (const client of Object.keys(CLIENT_PARTS) as Array<keyof typeof CLIENT_PARTS>) {
  test(`${client}: every Priorities id becomes a key the queue check accepts, and no two ids share one`, () => {
    const keys = new Map<string, string>();
    for (const id of idsFor(client)) {
      const key = queueItemKey(priorityId(id));
      assert.match(key, PATTERN, id);
      assert.equal(queueItemKey(priorityId(id)), key, `${id} is stable`);
      const other = keys.get(key);
      assert.ok(other === undefined || other === id, `${id} and ${other} share ${key}`);
      keys.set(key, id);
    }
  });
}

test("ids already in the accepted form keep their key, so existing records still show", () => {
  for (const id of ["buybox-suppression", "map-leakage", "schema-coverage", "aplus-tables"]) {
    assert.equal(queueItemKey(id), id);
  }
  assert.equal(queueItemKey(priorityId("finding:buy_box")), "buybox-suppression");
  assert.equal(queueItemKey(priorityId("finding:map_leakage")), "map-leakage");
});

test("Priorities writes and reads every record through the one helper", () => {
  const source = readFileSync(new URL("../lib/canvas-sdk/CommandCenter.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /entityKey: item\.id/);
  assert.doesNotMatch(source, /active\.(get|has)\(item\.id\)/);
  assert.match(source, /entityKey: queueItemKey\(item\.id\)/);
});
