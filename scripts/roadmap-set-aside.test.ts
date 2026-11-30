// node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/roadmap-set-aside.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { csvDocument } from "../lib/export/csv.ts";
import {
  ROADMAP_CSV_HEADER,
  ROADMAP_EXPORT_TABLE,
  columnCounts,
  evidenceHref,
  ownersFromStore,
  parseOrigin,
  queueItemKey,
  roadmapItems,
  roadmapOwner,
  roadmapSetAsideKey,
  setAsideCount,
  withoutSetAsides,
} from "../lib/export/roadmap-csv.ts";
import { roadmapExportSource } from "../lib/export/roadmap-export.ts";
import { shownCsv } from "../lib/export/shown.ts";
import { isExportTable } from "../lib/export/tables.ts";
import { rankPlan, type PlanItem, type UnrankedPlanItem } from "../lib/fender-canvas/roadmap-plan.ts";

const root = new URL("..", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, root), "utf8");

/** One action-tier plan item that needs action, with its own share of monitored listings. */
function item(id: string, affected: number, extra: Partial<UnrankedPlanItem> = {}): UnrankedPlanItem {
  return {
    id,
    kind: "signal",
    label: `Label ${id}`,
    percent: `${affected}%`,
    ratio: `${affected} of 100`,
    tone: "danger",
    statusLabel: "Critical",
    fact: `Fact ${id}.`,
    action: `Fix ${id}. Then check it.`,
    needsAction: true,
    noReading: false,
    loading: false,
    partial: null,
    open: { spokeId: "ecommerce", tab: "Out of Stock" },
    siteType: null,
    pages: [],
    evidence: null,
    categories: [],
    inputs: { affected, base: 100, unit: "listings", monthly: null, effort: "M", dependsOn: [], tier: "action" },
    ...extra,
  };
}

/** Twelve items, ranked: the plan the Roadmap lays out in three columns. */
function plan(): PlanItem[] {
  return rankPlan(Array.from({ length: 12 }, (_, index) => item(`signal:item_${index}`, 90 - index * 5)));
}

const none = new Set<string>();

test("a set-aside key fits the queue-item check (^[a-z0-9-]{2,60}$) and is stable", () => {
  const ids = [
    "finding:exact_official_product",
    "signal:rival:Acoustic Guitars",
    "source:www.some-very-long-community-domain-name.example.com/with/a/path",
    "own:pages",
    "x",
  ];
  for (const id of ids) {
    const key = queueItemKey(id);
    assert.match(key, /^[a-z0-9-]{2,60}$/, id);
    assert.equal(queueItemKey(id), key);
  }
  assert.equal(queueItemKey("finding:map_leakage"), "finding-map-leakage");
  // Priorities' kept ids are already valid, so one record serves both surfaces.
  assert.equal(roadmapSetAsideKey({ id: "finding:buy_box" }), "buybox-suppression");
  assert.equal(roadmapSetAsideKey({ id: "finding:map_leakage" }), "map-leakage");
  // Two long ids with the same prefix keep different keys.
  const long = "source:" + "a".repeat(80);
  assert.notEqual(queueItemKey(`${long}1`), queueItemKey(`${long}2`));
});

test("set-aside items leave the plan, the columns rebalance, and no column passes half", () => {
  const full = plan();
  const before = columnCounts(full);
  assert.equal(before.reduce((a, b) => a + b, 0), 12);
  const cleared = new Set([roadmapSetAsideKey(full[0]!), roadmapSetAsideKey(full[1]!), roadmapSetAsideKey(full[5]!)]);
  const kept = withoutSetAsides(full, cleared);
  const after = columnCounts(kept);
  assert.equal(after.reduce((a, b) => a + b, 0), 9);
  assert.equal(setAsideCount(full, cleared), 3);
  for (const count of after) assert.ok(count <= 9 / 2, `column holds ${count} of 9`);
  const shown = roadmapItems(kept).map((entry) => entry.id);
  for (const gone of [full[0]!, full[1]!, full[5]!]) assert.ok(!shown.includes(gone.id));
  // Ranks are 1 to N again.
  assert.deepEqual(
    kept.map((entry) => entry.rank),
    kept.map((_, index) => index + 1),
  );
  // Restore: with the record reopened the plan is the full plan again.
  assert.deepEqual(columnCounts(withoutSetAsides(full, none)), before);
});

test("the CSV lists every visible item with phase, owner, finding and evidence link", () => {
  const full = plan();
  const cleared = new Set([roadmapSetAsideKey(full[2]!)]);
  const source = roadmapExportSource({
    plan: full,
    cleared,
    owners: ownersFromStore({ "signal:item_3": { owner: "client", done: false }, junk: { owner: "nobody" } }),
    origin: parseOrigin("https://example.test/anything"),
    today: new Date("2026-11-30T12:00:00Z"),
    asOf: "Nov 30, 2026",
    focus: { kind: "brand" },
  });
  const visible = roadmapItems(withoutSetAsides(full, cleared));
  assert.equal(source.table, ROADMAP_EXPORT_TABLE);
  assert.equal(source.rows.length, visible.length);
  assert.deepEqual(
    source.rows.map((row) => row.key),
    visible.map((entry) => entry.id),
  );
  assert.deepEqual(source.header.slice(0, 5), ["Phase", "#", "What to do", "Owner", "Finding"]);
  const col = (name: (typeof ROADMAP_CSV_HEADER)[number]) => source.header.indexOf(name);
  for (const row of source.rows) {
    assert.match(row.cells[col("Phase")]!, /^Days (1 to 30|31 to 60|61 to 90) · /);
    assert.match(row.cells[col("Finding")]!, /^Label /);
    assert.match(row.cells[col("Evidence link")]!, /^https:\/\/example\.test\/dashboard\?spoke=ecommerce&tab=out-of-stock$/);
  }
  const owner = (id: string) => source.rows.find((row) => row.key === id)?.cells[col("Owner")];
  assert.equal(owner("signal:item_3"), "Client team");
  assert.equal(owner("signal:item_4"), "Not assigned");
  assert.match(source.filter ?? "", /1 item set aside or done, left out\./);

  const csv = shownCsv(source, { keys: visible.map((entry) => entry.id), search: "", sort: null, filter: null, scope: null }, null);
  const lines = csv.trim().split("\n");
  // Four provenance rows, the header, then one line per visible item.
  assert.equal(lines.length, 4 + 1 + visible.length);
  assert.equal(csvDocument([[...ROADMAP_CSV_HEADER]]).trim(), lines[4]);
});

test("the Priorities default owner and the evidence focus carry into the file", () => {
  const [buyBox] = rankPlan([item("finding:buy_box", 40, { kind: "finding" })]);
  assert.equal(roadmapOwner(buyBox!, {}), "IntoFocus AI");
  const href = evidenceHref(
    { open: { spokeId: "aeo", tab: "Citation Ecosystem" }, evidence: { field: "domain", value: "reddit.com" } },
    "ledlenser",
    "fender",
    null,
  );
  assert.equal(href, "/dashboard?client=ledlenser&spoke=aeo&tab=citation-ecosystem&evidence=domain%3Areddit.com");
  assert.equal(parseOrigin("javascript:alert(1)"), null);
  assert.equal(parseOrigin(42), null);
});

test("the Roadmap download is registered and the panel wires set-aside, history and CSV", () => {
  assert.ok(isExportTable(ROADMAP_EXPORT_TABLE));
  assert.match(read("lib/export/load-table.ts"), /"roadmap-plan": loadRoadmapSource/);
  const panel = read("components/v3/live/RoadmapFindingsPanel.tsx");
  assert.match(panel, /useCheckSetAsides\(SET_ASIDE_CHECKS\.commandCenterQueue/);
  assert.match(panel, /<SetAsideHistory ctl=\{ctl\} \/>/);
  assert.match(panel, /leaves the Roadmap and its counts/);
  assert.match(panel, /<RoadmapSetAsideForm /);
  assert.match(panel, /<RoadmapDownload /);
  // The form sits outside the three columns, so it opens across the full width.
  assert.ok(panel.indexOf("<RoadmapSetAsideForm") < panel.indexOf('className="roadmap-phases"'));
  for (const file of ["RoadmapFindingsPanel.tsx", "RoadmapPhase.tsx", "RoadmapPlanParts.tsx"]) {
    assert.ok(read(`components/v3/live/${file}`).split("\n").length <= 400, file);
  }
});
