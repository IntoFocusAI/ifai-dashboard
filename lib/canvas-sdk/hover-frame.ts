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
