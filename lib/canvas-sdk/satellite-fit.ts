import { satelliteFitRadius } from "@/lib/canvas-sdk/hero-fit";
import { satelliteClusters } from "@/lib/canvas-sdk/satellite-clusters";
import type { CanvasEdge, CanvasNode, CanvasSpec } from "@/lib/canvas-sdk/types";

export type SatelliteGroup = { parent: CanvasNode; nodes: CanvasNode[]; edges: CanvasEdge[] };

/** Clear space between two circles on the map. */
const CIRCLE_GAP = 16;
const PUSH_STEP = 6;
const MAX_PUSH = 240;
/** How far a satellite may turn around its parent to find a clear spot (radians). */
const MAX_TURN = (40 * Math.PI) / 180;
const TURN_STEP = (2 * Math.PI) / 180;

type Circle = { x: number; y: number; r: number };

function overlaps(a: Circle, b: Circle): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + CIRCLE_GAP;
}

function angleSpan(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * The clear spot closest to where a satellite wants to sit. It may turn up to MAX_TURN
 * either way, move out up to MAX_PUSH, or move in as far as its parent allows. Pushing
 * a satellite only outward along its own line sent it far past its siblings whenever a
 * neighbouring cluster sat on that line.
 */
function nearestClearSpot(parent: Circle, angle: number, distance: number, r: number, others: Circle[]): Circle {
  const at = (d: number, a: number): Circle => ({ x: parent.x + d * Math.cos(a), y: parent.y + d * Math.sin(a), r });
  const ideal = at(distance, angle);
  const nearest = Math.min(distance, parent.r + CIRCLE_GAP + r);
  let best: Circle | null = null;
  let bestShift = Infinity;
  const steps = Math.floor((distance - nearest) / PUSH_STEP);
  for (let d = distance - steps * PUSH_STEP; d <= distance + MAX_PUSH; d += PUSH_STEP) {
    // Moving out counts twice: distance from the parent is what reads as a stray bubble.
    const outward = Math.max(0, d - distance);
    if (2 * outward >= bestShift) break;
    for (let turn = 0; turn <= MAX_TURN; turn += TURN_STEP) {
      for (const sign of turn === 0 ? [1] : [1, -1]) {
        const circle = at(d, angle + sign * turn);
        const shift = Math.hypot(circle.x - ideal.x, circle.y - ideal.y) + outward;
        if (shift >= bestShift || others.some((other) => overlaps(circle, other))) continue;
        best = circle;
        bestShift = shift;
      }
    }
  }
  return best ?? at(distance + MAX_PUSH, angle);
}

/**
 * Grow each satellite to fit its hero text, then place the group around its parent:
 * same directions and distances as stored, each moved to the nearest spot where no circle
 * touches the parent, a sibling, or any other bubble on the map. A group whose satellites
 * keep their stored size is unchanged.
 */
export function fitSatelliteGroup(group: SatelliteGroup, obstacles: Circle[]): SatelliteGroup {
  const radii = group.nodes.map((node) => satelliteFitRadius(node));
  if (radii.every((r, index) => r === group.nodes[index].r)) return group;

  const { parent } = group;
  // Angles are measured from the group's average direction, so a group that straddles
  // the 180 degree line does not wrap around to the far side of its parent.
  const base = Math.atan2(
    group.nodes.reduce((sum, node) => sum + Math.sin(Math.atan2(node.y - parent.y, node.x - parent.x)), 0),
    group.nodes.reduce((sum, node) => sum + Math.cos(Math.atan2(node.y - parent.y, node.x - parent.x)), 0),
  );
  const order = group.nodes
    .map((node, index) => ({
      index,
      angle: base + angleSpan(base, Math.atan2(node.y - parent.y, node.x - parent.x)),
      distance: Math.max(Math.hypot(node.x - parent.x, node.y - parent.y), parent.r + CIRCLE_GAP + radii[index]),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Neighbours need enough angle between them that their circles clear each other.
  const needed = order.slice(1).map((item, i) => {
    const prev = order[i];
    const reach = Math.min(item.distance, prev.distance);
    const chord = Math.min(0.999, (radii[item.index] + radii[prev.index] + CIRCLE_GAP) / (2 * reach));
    return Math.max(angleSpan(prev.angle, item.angle), 2 * Math.asin(chord));
  });
  const span = needed.reduce((sum, step) => sum + step, 0);
  const middle = (order[0].angle + order[order.length - 1].angle) / 2;
  let angle = middle - span / 2;
  order.forEach((item, i) => {
    if (i > 0) angle += needed[i - 1];
    item.angle = angle;
  });

  const placed: Circle[] = [];
  const nodes = [...group.nodes];
  for (const item of order) {
    const circle = nearestClearSpot(parent, item.angle, item.distance, radii[item.index], [...obstacles, ...placed]);
    placed.push(circle);
    nodes[item.index] = { ...group.nodes[item.index], x: Math.round(circle.x), y: Math.round(circle.y), r: circle.r };
  }

  const edges = nodes.map((node, index) => {
    const kind = group.edges[index]?.kind;
    const edge: CanvasEdge = { x1: parent.x, y1: parent.y, x2: node.x, y2: node.y };
    return kind ? { ...edge, kind } : edge;
  });
  return { parent, nodes, edges };
}

/** Fit every group. Main bubbles and the other groups' satellites are obstacles. */
export function fitSatelliteGroups(groups: SatelliteGroup[], mainNodes: CanvasNode[]): SatelliteGroup[] {
  const fitted: SatelliteGroup[] = [];
  groups.forEach((group, index) => {
    // Satellites still to be placed count at their grown size, so this group leaves them room.
    const pending = groups
      .slice(index + 1)
      .flatMap((other) => other.nodes)
      .map((node) => ({ x: node.x, y: node.y, r: satelliteFitRadius(node) }));
    const done = fitted.flatMap((other) => other.nodes).map(({ x, y, r }) => ({ x, y, r }));
    const obstacles = [...mainNodes.map(({ x, y, r }) => ({ x, y, r })), ...pending, ...done];
    fitted.push(fitSatelliteGroup(group, obstacles));
  });
  return fitted;
}

/** The map's satellite groups, each fitted to its hero text, plus the trunk edges. */
export function fittedSatelliteClusters(spec: CanvasSpec): { groups: SatelliteGroup[]; trunk: CanvasEdge[] } {
  const clusters = satelliteClusters(spec);
  const satelliteIds = new Set(clusters.groups.flatMap((group) => group.nodes.map((node) => node.id)));
  const mainNodes = (spec.nodes ?? []).filter((node) => !satelliteIds.has(node.id));
  return { groups: fitSatelliteGroups(clusters.groups, mainNodes), trunk: clusters.trunk };
}

/** Map-space box around a main bubble and its fitted satellites, halos included. */
export function groupBounds(
  groups: SatelliteGroup[],
  node: CanvasNode,
  halo = 30,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const circles = [node, ...(groups.find((group) => group.parent.id === node.id)?.nodes ?? [])];
  return {
    minX: Math.min(...circles.map((c) => c.x - c.r - halo)),
    minY: Math.min(...circles.map((c) => c.y - c.r - halo)),
    maxX: Math.max(...circles.map((c) => c.x + c.r + halo)),
    maxY: Math.max(...circles.map((c) => c.y + c.r + halo)),
  };
}
