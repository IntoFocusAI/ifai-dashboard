import assert from "node:assert/strict";
import test from "node:test";
import { canonicalTip } from "../components/v3/live/ai-search/citation-canonical-tip.ts";

test("tooltip shows the canonical URL when it differs from the raw URL", () => {
  assert.equal(
    canonicalTip({ rawUrl: "https://a.example/p?utm=1", canonicalUrl: "https://a.example/p" }),
    "https://a.example/p",
  );
});

test("no tooltip when canonical and raw URLs match", () => {
  assert.equal(canonicalTip({ rawUrl: "https://a.example/p", canonicalUrl: "https://a.example/p" }), null);
});
