// node --experimental-strip-types --test scripts/engine-comparison-hero-links.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\s+/g, " ");
const DIR = "components/v3/live/ai-search";

/* X-36 round 3b (Brian Magazu, 8 to 9 Dec 2026): Engine Comparison's four hero cards show no N of M
   line; each percentage keeps the N of M in its custom tooltip and itself opens the rows that line
   used to open on Run Details. */
test("Engine Comparison rate percentages open their resolved answers and keep the tooltip", () => {
  const lead = read(`${DIR}/EngineComparisonLead.tsx`);
  assert.match(
    lead,
    /<EvidenceLink focus=\{\{ field: "role", value: `\$\{role\}\/resolved` \}\} tab=\{AI_TABS\.simulations\}> <MixedScoringTip mixed=\{mixed\} basis=\{\{ label: `\$\{title\} rate`, note: leadRateTip\(tally\) \}\}> \{lead\.rate\} <\/MixedScoringTip> <\/EvidenceLink>/,
  );
  assert.doesNotMatch(lead, /data-ai-role-total/);
  assert.doesNotMatch(lead, /resolved answers"\}/);
});

test("Live web and Model memory open their group's Unbranded Discovery answers with the switch set", () => {
  const groups = read(`${DIR}/EngineGroupHeroes.tsx`);
  assert.match(groups, /focus=\{\{ field: "role", value: "unbranded_discovery\/resolved" \}\}/);
  assert.match(groups, /onOpen=\{\(\) => setEngineGroupChoice\(group\)\}/);
  assert.match(groups, /setEngineGroupChoice\(group\)\} > <MixedScoringTip/);
  assert.match(groups, /<CitationPieDisc pie=\{ratePie\(`engine-group-\$\{group\}`/);
  assert.doesNotMatch(groups, /data-ai-engine-group-total/);

  const link = read(`${DIR}/EvidenceLink.tsx`);
  assert.match(link, /setEvidenceFocus\(focus\); onOpen\?\.\(\);/);
  const css = read("lib/canvas-sdk/canvas-sdk.css");
  assert.match(css, /\.ai-engine-comparison-band \.ai-lead-figure > \.ifai-evidence-link \{ color: inherit !important;/);
});
