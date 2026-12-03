import assert from "node:assert/strict";
import { test } from "node:test";
import { amazonProductUrl, isAsin, AMAZON_MARKETPLACE_ORIGIN } from "../lib/amazon-url.ts";

test("a valid ASIN opens its Amazon product page", () => {
  assert.equal(amazonProductUrl("B0BXYZ1234"), "https://www.amazon.com/dp/B0BXYZ1234");
  assert.equal(AMAZON_MARKETPLACE_ORIGIN, "https://www.amazon.com");
});

test("values that are not ASINs give no link", () => {
  for (const bad of ["", "b0bxyz1234", "B0BXYZ123", "B0BXYZ12345", "B0BXY Z123", "B0BXYZ123!", null, undefined]) {
    assert.equal(amazonProductUrl(bad), null, String(bad));
  }
  assert.equal(isAsin(1234567890), false);
  assert.equal(isAsin("0123456789"), true);
});
