// X-40: the staff Brand family page matches spellings the way the database does
// (command.client_brand_family.brand_key) and names no client.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { brandKey, cleanBrand } from "../lib/client/brand-family-path.ts";

test("brand keys fold case, spaces and punctuation as the database does", () => {
  assert.equal(brandKey("LED Lenser"), "led lenser");
  assert.equal(brandKey("led-lenser"), "led lenser");
  assert.equal(brandKey("  Squier! "), "squier");
});

test("a brand name is tidied, and refused when empty, punctuation only or over 80 characters", () => {
  assert.equal(cleanBrand("  Durvet   Test  Brand "), "Durvet Test Brand");
  assert.equal(cleanBrand("   "), null);
  assert.equal(cleanBrand("---"), null);
  assert.equal(cleanBrand("x".repeat(81)), null);
});

test("staff pages fall back to the default client, never a named one", () => {
  for (const page of ["brand-family", "sites-to-review", "actuation-records"]) {
    const src = readFileSync(`app/(canvas)/dashboard/${page}/page.tsx`, "utf8");
    assert.match(src, /isClientKey\(raw\) \? raw : defaultClientKey\(\)/, page);
    assert.doesNotMatch(src, /"fender"|"ledlenser"/, page);
  }
});
