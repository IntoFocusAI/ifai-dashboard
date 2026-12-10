// ST-01, Brian Magazu, 10 Dec 2026: the column always fits (lowest-priority analysis lines drop
// first), and the hover slide keeps the hovered group clear of the map controls.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clearOfBoxes, clearShare, meetsBoxes, type Box } from "../lib/canvas-sdk/hover-frame.ts";
import { linesToDrop } from "../lib/canvas-sdk/story/useStoryFit.ts";

/** A column whose bottom is 600 with every line, each line taking `heights[i]`. */
function column(heights: Record<string, number>) {
  return (dropped: string[]) => 600 - dropped.reduce((sum, key) => sum + heights[key], 0);
}

test("nothing drops when the column already fits", () => {
  assert.deepEqual(linesToDrop(["a", "b"], 640, column({ a: 20, b: 20 })), []);
});

test("the lowest-priority line drops first, and only as many as needed", () => {
  assert.deepEqual(linesToDrop(["a", "b"], 585, column({ a: 20, b: 20 })), ["b"]);
  assert.deepEqual(linesToDrop(["a", "b"], 565, column({ a: 20, b: 20 })), ["b", "a"]);
});

test("when every line is gone the rest of the column stays", () => {
  assert.deepEqual(linesToDrop(["a"], 100, column({ a: 20 })), ["a"]);
});

const box = (minX: number, minY: number, maxX: number, maxY: number): Box => ({ minX, minY, maxX, maxY });
const room = { left: 330, top: 64, right: 1280, bottom: 720 };
// The Guided tour pill and the zoom buttons, bottom right.
const controls = [box(1100, 600, 1264, 640), box(1220, 520, 1264, 590)];

test("a group already clear of the controls keeps its slide", () => {
  const circles = [box(800, 300, 900, 400)];
  assert.deepEqual(clearOfBoxes({ dx: 10, dy: 0 }, circles, box(770, 270, 930, 430), room, controls), { dx: 10, dy: 0 });
});

test("a satellite on the controls moves up or left, whichever is shorter, and ends clear", () => {
  // A satellite sitting just on top of the pill: a short move up clears it.
  const circles = [box(1000, 400, 1100, 500), box(1120, 560, 1180, 620)];
  const group = box(970, 370, 1210, 650);
  const slide = clearOfBoxes({ dx: 0, dy: 0 }, circles, group, room, controls);
  assert.equal(slide.dx, 0);
  assert.ok(slide.dy < 0);
  assert.ok(!meetsBoxes(circles, controls, slide.dx, slide.dy));
  // The share of the slide after which it no longer meets them.
  const share = clearShare(circles, controls, slide.dx, slide.dy);
  assert.ok(share > 0 && share <= 1);
  assert.ok(!meetsBoxes(circles, controls, slide.dx * share, slide.dy * share));
});

test("a slide that cannot clear the controls without leaving the room is unchanged", () => {
  const circles = [box(400, 80, 1250, 700)];
  assert.deepEqual(clearOfBoxes({ dx: 0, dy: 0 }, circles, box(370, 70, 1260, 710), room, controls), { dx: 0, dy: 0 });
});
