export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export type FrameRoom = {
  /** Screen-space room the map can use: right of the signal slots, below the header. */
  left: number;
  top: number;
  right: number;
  bottom: number;
};

const MARGIN = 16;

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/**
 * How far to slide the map, in screen pixels, for a hovered group.
 * The group must sit inside the room, clear of the story column. Within that, the slide keeps
 * every main bubble out from under the column and on screen when it can, and moves only as far
 * as those limits need: a group already clear does not move (Brian Magazu, 10 Dec 2026: smooth
 * and minimal movement, no back-and-forth). Vertically it moves only as far as the group needs.
 */
export function hoverSlide(group: Box, mains: Box, room: FrameRoom): { dx: number; dy: number } {
  const groupLow = room.left + MARGIN - group.minX;
  const groupHigh = room.right - MARGIN - group.maxX;
  const mainsLow = room.left + MARGIN - mains.minX;
  const mainsHigh = room.right - MARGIN - mains.maxX;

  const low = Math.max(groupLow, mainsLow);
  const high = Math.min(groupHigh, mainsHigh);
  const dx =
    low <= high
      ? clamp(0, low, high)
      : groupLow <= groupHigh
        ? clamp(0, groupLow, groupHigh)
        : groupLow;

  const topLow = room.top + MARGIN - group.minY;
  const bottomHigh = room.bottom - MARGIN - group.maxY;
  const dy = topLow <= bottomHigh ? clamp(0, topLow, bottomHigh) : topLow;
  return { dx: Math.round(dx), dy: Math.round(dy) };
}

/** The camera's ease (iom-theme.css, `.camera-animating`): cubic-bezier(0.45, 0.05, 0.55, 0.95). */
const EASE = [0.45, 0.05, 0.55, 0.95] as const;

/**
 * The share of the camera's slide time after which it has covered `share` of the distance
 * (0 to 1), read off the ease curve. Satellites held back from the story column show from then.
 */
export function slideTimeShare(share: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  const [x1, y1, x2, y2] = EASE;
  const bezier = (s: number, a: number, b: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  for (let i = 1; i <= 200; i += 1) {
    const s = i / 200;
    if (bezier(s, y1, y2) >= share) return bezier(s, x1, x2);
  }
  return 1;
}

/** Whether any circle box, moved by (dx, dy), comes within `gap` of any of the boxes. */
export function meetsBoxes(circles: Box[], boxes: Box[], dx = 0, dy = 0, gap = 0): boolean {
  return circles.some((c) =>
    boxes.some((b) => c.minX + dx < b.maxX + gap && c.maxX + dx > b.minX - gap && c.minY + dy < b.maxY + gap && c.maxY + dy > b.minY - gap),
  );
}

/**
 * The map controls (the Guided tour pill and the zoom buttons, bottom right) are kept clear of
 * the hovered group as the story column is (Brian Magazu, 10 Dec 2026). When the slide would
 * leave a circle on a control, it goes further up or further left, whichever is shorter and
 * keeps the group in the room (clear of the column, below the header). When neither can, the
 * slide is unchanged and the caller keeps the satellites hidden.
 */
export function clearOfBoxes(slide: { dx: number; dy: number }, circles: Box[], group: Box, room: FrameRoom, boxes: Box[]): { dx: number; dy: number } {
  const { dx, dy } = slide;
  if (!boxes.length || !meetsBoxes(circles, boxes, dx, dy, MARGIN)) return slide;
  const hits = circles.flatMap((c) => boxes.filter((b) => meetsBoxes([c], [b], dx, dy, MARGIN)).map((b) => ({ c, b })));
  const up = Math.max(...hits.map(({ c, b }) => c.maxY + dy - (b.minY - MARGIN)));
  const left = Math.max(...hits.map(({ c, b }) => c.maxX + dx - (b.minX - MARGIN)));
  const options = [
    { dx, dy: Math.round(dy - up), cost: up, ok: group.minY + dy - up >= room.top + MARGIN },
    { dx: Math.round(dx - left), dy, cost: left, ok: group.minX + dx - left >= room.left + MARGIN },
  ].filter((option) => option.ok && option.cost > 0 && !meetsBoxes(circles, boxes, option.dx, option.dy));
  options.sort((a, b) => a.cost - b.cost);
  return options[0] ? { dx: options[0].dx, dy: options[0].dy } : slide;
}

/**
 * The share of a slide (0 to 1) after which no circle meets the boxes for the rest of it; 0 when
 * none meets them at the start. Satellites held back from the controls show from then.
 */
export function clearShare(circles: Box[], boxes: Box[], dx: number, dy: number): number {
  let share = 0;
  for (let i = 0; i <= 100; i += 1) if (meetsBoxes(circles, boxes, (dx * i) / 100, (dy * i) / 100)) share = Math.min(1, (i + 1) / 100);
  return share;
}
