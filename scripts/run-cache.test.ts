// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/run-cache.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ApiRunSummary } from "../lib/ai-search/api-runs.ts";
import { apiRunCacheKey } from "../lib/export/action-items-export.ts";
import { createRunCache, runCacheScope, tokenUser } from "../lib/export/run-cache.ts";

function jwt(payload: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256" })}.${part(payload)}.signature`;
}

test("a run read once is answered from the cache until it expires", async () => {
  let clock = 0;
  const cache = createRunCache({ ttlMs: 1000, max: 10, now: () => clock });
  let reads = 0;
  const load = async () => ({ phase: "ready", n: ++reads });
  assert.equal((await cache.read("a", load)).n, 1);
  clock = 999;
  assert.equal((await cache.read("a", load)).n, 1);
  clock = 1000;
  assert.equal((await cache.read("a", load)).n, 2, "expired: read again");
});

test("two asks at once share one read", async () => {
  const cache = createRunCache({ ttlMs: 1000, max: 10 });
  let reads = 0;
  const load = async () => {
    reads += 1;
    return { phase: "ready" };
  };
  await Promise.all([cache.read("a", load), cache.read("a", load)]);
  assert.equal(reads, 1);
});

test("a failed or thrown read is not kept", async () => {
  const cache = createRunCache({ ttlMs: 1000, max: 10 });
  await cache.read("a", async () => ({ phase: "error" }));
  await assert.rejects(cache.read("b", async () => Promise.reject(new Error("network"))));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cache.size(), 0);
  let reads = 0;
  await cache.read("a", async () => ({ phase: "ready", n: ++reads }));
  assert.equal(reads, 1, "asked again after the failure");
});

test("the least recently used run is dropped past the limit", async () => {
  const cache = createRunCache({ ttlMs: 1000, max: 2 });
  const reads: string[] = [];
  const load = (key: string) => async () => {
    reads.push(key);
    return { phase: "ready" };
  };
  await cache.read("a", load("a"));
  await cache.read("b", load("b"));
  await cache.read("a", load("a")); // a is now the most recent
  await cache.read("c", load("c")); // drops b
  await cache.read("a", load("a"));
  await cache.read("b", load("b"));
  assert.deepEqual(reads, ["a", "b", "c", "b"]);
  assert.equal(cache.size(), 2);
});

test("cache keys name the brand and the signed-in user; no user, no cache", () => {
  const staff = jwt({ sub: "user-staff", role: "authenticated" });
  const org = jwt({ sub: "user-org", role: "authenticated" });
  assert.equal(tokenUser(staff), "user-staff");
  assert.equal(runCacheScope("fender", staff), "fender:user-staff");
  assert.notEqual(runCacheScope("fender", staff), runCacheScope("fender", org), "one login never reads another's");
  assert.notEqual(runCacheScope("fender", staff), runCacheScope("ledlenser", staff), "one brand never reads another's");
  assert.equal(runCacheScope("fender", null), null);
  assert.equal(runCacheScope("fender", jwt({ role: "anon" })), null);
  assert.equal(runCacheScope("fender", "not-a-token"), null);
});

test("an API run that grew is read again", () => {
  const run = {
    audit_run_id: "a1",
    run_state: "partial",
    attempted_calls: 10,
    answered_calls: 9,
    completed_at: null,
  } as unknown as ApiRunSummary;
  assert.notEqual(apiRunCacheKey(run), apiRunCacheKey({ ...run, answered_calls: 10 }));
  assert.notEqual(apiRunCacheKey(run), apiRunCacheKey({ ...run, run_state: "completed" }));
});

test("the fix-list download caches runs per login and brand", () => {
  const source = readFileSync(new URL("../lib/export/action-items-export.ts", import.meta.url), "utf8");
  assert.match(source, /viewerAccessToken\(\)\.then\(\(token\) => runCacheScope\(activeClientKey\(\), token\)\)/);
  assert.match(source, /return scope \? cache\.read\(`\$\{scope\}:\$\{key\}`, load\) : load\(\);/);
});
