// ST-01 layout spike (Worker 37.3): the Summary Today column at rest and the map's rest pan.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { CanvasSpec } from "../lib/canvas-sdk/types.ts";
import { todayRestPan, TODAY_COLUMN_RIGHT } from "../lib/canvas-sdk/useTodayColumn.ts";
import { buildHubSlots, buildHubToday, type HubSlotInput } from "../lib/fender-canvas/hub-slots.ts";

const spec = (minX: number) =>
  ({
    viewBox: { w: 1600, h: 1000 },
    nodes: [
      { id: "hub", x: 800, y: 500, r: 100 },
      { id: "left", x: minX + 130, y: 500, r: 100 },
    ],
  }) as unknown as CanvasSpec;

test("rest pan: pans right only as far as the column needs, never zooms", () => {
  // 1600x1000 view box in a 1600x1000 viewport: fit 1, no letterbox. Left bubble edge (with halo) at minX.
  const size = { w: 1600, h: 1000, left: 0 };
  assert.equal(todayRestPan(spec(500), size), 0, "a map already clear of the column stays put");
  assert.equal(todayRestPan(spec(100), size), TODAY_COLUMN_RIGHT - 100, "the left bubble lands just clear of the column");
  assert.equal(todayRestPan(spec(100), { ...size, left: 50 }), TODAY_COLUMN_RIGHT - 150, "a viewport inset counts");
  assert.equal(todayRestPan(spec(100), { w: 0, h: 0, left: 0 }), 0, "nothing measured, no pan");
});

test("rest cards are the bubbles' own X-22 cards, so a figure reads the same at rest and on hover", () => {
  const input = {
    suppressed: "loading",
    ai: { phase: "loading" },
    findability: { phase: "loading" },
    missingSpecPages: null,
    phaseOneValue: "",
    phaseOneDetail: "",
    commandItems: [],
    plan: [],
    estimates: null,
  } as HubSlotInput;
  const feeds = buildHubSlots(input);
  const today = buildHubToday(input, feeds);
  assert.equal(today.bubbleId, "hub-today");
  assert.deepEqual(today.slots.map((s) => s.role), ["gap", "opportunity", "action"]);
  const all = Object.values(feeds).flatMap((feed) => feed.slots);
  for (const slot of today.slots) assert.ok(all.includes(slot), `${slot.role} is one bubble's card`);
});
