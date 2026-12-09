// node --experimental-strip-types --test scripts/round3b-disclosures.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\s+/g, " ");

/* Brian Magazu, 9 Dec 2026: the Buy Box explainer reads Draft B, its detail moves into the Buy Box
   tooltip, and Findability's "To do from the recheck" row starts closed. */
test("the Buy Box explainer says the rule in one sentence; the detail is in its Buy Box tooltip", () => {
  const panel = read("components/v3/live/SuppressedListingsPanel.tsx");
  assert.match(
    panel,
    /Amazon withholds the <DefinedTerm term="Buy Box" more=\{BUY_BOX_DETAIL\} \/> when the offer costs more than the lowest price it found elsewhere\. <ReadingNotes/,
  );
  assert.match(panel, /BUY_BOX_DETAIL = "Amazon does not name the store with that lowest price, and a listing can be withheld for other reasons too\. A price cause is confirmed only where Amazon published that price\."/);
  assert.doesNotMatch(panel, /Amazon does not name that retailer/);
  assert.doesNotMatch(panel, /recently found outside Amazon/);
  const term = read("components/v3/live/DefinedTerm.tsx");
  assert.match(term, /const description = more \? `\$\{base\} \$\{more\}` : base;/);
  assert.match(term, /data-ifai-tooltip-desc=\{description\}/);
});

test("Findability's to-do row starts closed and opens from its heading", () => {
  const todos = read("components/v3/live/findability/FindabilityTodoLists.tsx");
  assert.match(todos, /const \[open, setOpen\] = useState\(false\);/);
  assert.match(todos, /aria-expanded=\{open\}/);
  assert.match(todos, /To do from the recheck <OutcomeChevron \/> <\/button>/);
  assert.match(todos, /hidden=\{!open\} data-findability-todos-body=""/);
});
