// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/map-duration.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  MAP_DURATION_VIEW,
  durationSortValue,
  durationText,
  durationTip,
  listingDuration,
  mapDurationLookup,
  type MapDurationRow,
} from "../lib/fender-canvas/map-duration.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/* FDD R-09: MAP is exposure, including how long a listing has been below MAP (duration). */

const NOW = Date.parse("2026-11-30T12:00:00Z");
const names = (channel: string) =>
  ({ amazon: "Amazon", walmart: "Walmart", "musicians-friend": "Musician's Friend" })[channel] ?? channel;

function run(partial: Partial<MapDurationRow> & { asin: string; channel: string; below_since: string }): MapDurationRow {
  return {
    history_from: "2026-10-20T00:26:19Z",
    started_before_history: false,
    below_days_30d: null,
    tracked_days_30d: null,
    ...partial,
  };
}

test("the figure leads with days below MAP in the last 30; the tip adds each channel's streak", () => {
  const lookup = mapDurationLookup([
    run({ asin: "B0TEST0001", channel: "amazon", below_since: "2026-11-26T12:00:00Z", below_days_30d: "15.6", tracked_days_30d: "30.0" }),
    run({ asin: "b0test0001 ", channel: "musicians-friend", below_since: "2026-11-18T12:00:00Z", below_days_30d: 12, tracked_days_30d: 30 }),
  ]);
  const duration = listingDuration("B0TEST0001", lookup, names, NOW);
  assert.ok(duration);
  // Amazon has more days below MAP (15.6) than Musician's Friend (12), though its streak is shorter.
  assert.equal(durationText(duration), "16 of 30 days");
  assert.equal(durationSortValue(duration), 15.6);
  assert.equal(
    durationTip(duration),
    "Amazon: below MAP 16 of the last 30 days; current streak 4 days, since Nov 26, 2026. " +
      "Musician's Friend: below MAP 12 of the last 30 days; current streak 12 days, since Nov 18, 2026.",
  );
});

test("a streak that began before the history reads as at least that long, out of the days on record", () => {
  const lookup = mapDurationLookup([
    run({
      asin: "B0TEST0002",
      channel: "walmart",
      below_since: "2026-11-04T23:52:04Z",
      started_before_history: true,
      below_days_30d: "25.5",
      tracked_days_30d: "25.9",
    }),
  ]);
  const duration = listingDuration("B0TEST0002", lookup, names, NOW);
  assert.ok(duration);
  assert.equal(durationText(duration), "26 of 26 days");
  assert.equal(
    durationTip(duration),
    "Walmart: below MAP 26 of the last 26 days; current streak at least 25 days, since Nov 4, 2026, when the price history starts.",
  );
});

test("under a day, a one-day streak, and a listing not below MAP", () => {
  const lookup = mapDurationLookup([
    run({ asin: "B0TEST0003", channel: "amazon", below_since: "2026-11-30T05:00:00Z", below_days_30d: "0.3", tracked_days_30d: 30 }),
    run({ asin: "B0TEST0004", channel: "amazon", below_since: "2026-11-29T06:00:00Z", below_days_30d: 1.2, tracked_days_30d: 30 }),
  ]);
  const short = listingDuration("B0TEST0003", lookup, names, NOW)!;
  assert.equal(durationText(short), "Under 1 of 30 days");
  assert.match(durationTip(short), /below MAP under 1 of the last 30 days; current streak under a day, since Nov 30, 2026\.$/);
  assert.match(durationTip(listingDuration("B0TEST0004", lookup, names, NOW)!), /current streak 1 day, since Nov 29, 2026\.$/);
  assert.equal(listingDuration("B0TEST0005", lookup, names, NOW), null);
  assert.equal(durationSortValue(null), null);
});

test("the MAP table shows the column only when the duration read answered", () => {
  const table = read("components/v3/live/MapListingsTable.tsx");
  assert.match(table, /const runs = !pricesNotStored && durations \? durations : null;/);
  assert.match(table, /mapColumns\(model, lookup != null, runs != null\)/);
  const panel = read("components/v3/live/MapChannelPanel.tsx");
  assert.match(panel, /loadMapDurations\(asins\)/);
  assert.match(panel, /durations=\{durations\}/);
  assert.match(panel, /now: Date\.now\(\)/);
});

test("the R-09 history migration is additive; the R-10 step 4 drops wait for Brian Watson", () => {
  const additive = read("supabase/migrations/20261130180000_r09_map_violation_runs.sql");
  assert.match(additive, /ADDITIVE ONLY\. NOT APPLIED\./);
  assert.match(additive, new RegExp(`create view public\\.${MAP_DURATION_VIEW} with \\(security_invoker = true\\)`));
  assert.match(additive, new RegExp(`create view ledlenser\\.${MAP_DURATION_VIEW} with \\(security_invoker = true\\)`));
  const statements = additive
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  assert.doesNotMatch(statements, /\b(alter|drop|delete|update|truncate|insert)\b/i);
  assert.doesNotMatch(statements, /grant[^;]*\banon\b/i);

  for (const file of [
    "supabase/migrations/20261130130000_r10_step4a_views_stop_retailer_columns.sql",
    "supabase/migrations/20261130140000_r10_step4b_drop_retailer_columns.sql",
  ]) {
    const sql = read(file);
    assert.match(sql, /NOT APPLIED; non-additive \(ALTERING[^)]*\); Brian Watson applies\./, file);
    assert.match(sql, /^-- Undo/m, file);
  }
});
