import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { STORY_BUBBLE } from "@/lib/story/types";

const STORY_BUBBLES = new Set(Object.values(STORY_BUBBLE));

/**
 * Whether hovering or focusing this bubble swaps the left column (and slides the map): only the
 * four data spokes (decisions 125 to 127). With the story column (ST-01) the stories decide; with
 * the X-22 cards, the bubbles that have cards; with neither, every main bubble.
 */
export function bubbleHasSignals(spec: Pick<CanvasSpec, "story" | "hubSlots">, nodeId: string): boolean {
  if (spec.story) return STORY_BUBBLES.has(nodeId);
  return !spec.hubSlots || Boolean(spec.hubSlots[nodeId]);
}
