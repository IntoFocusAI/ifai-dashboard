// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/hero-loading.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { isLoadingHeroValue, satelliteHeroLayout } from "../lib/canvas-sdk/hero-fit.ts";

test("a pending figure is recognised, a real or unavailable one is not", () => {
  assert.equal(isLoadingHeroValue("Loading"), true);
  assert.equal(isLoadingHeroValue(" Loading run "), true);
  assert.equal(isLoadingHeroValue("61.2%"), false);
  assert.equal(isLoadingHeroValue("Not available*"), false);
  assert.equal(isLoadingHeroValue("Read unavailable"), false);
});

test("the loading bubble keeps a value row, so the ring takes the word's place without moving anything", () => {
  const { rows } = satelliteHeroLayout("Findability", "Loading", "Exact page", false);
  assert.ok(rows.some((row) => row.kind === "value" || row.kind === "valueText"));
});
