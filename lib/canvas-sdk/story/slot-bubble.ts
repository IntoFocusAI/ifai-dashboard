import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { STORY_BUBBLE } from "@/lib/story/types";

const STORY_BUBBLES = new Set(Object.values(STORY_BUBBLE));

/**
 * Whether hovering or focusing this bubble swaps the left column (and slides the map): with the
 * story column (ST-01), only the four data spokes (decisions 125 to 127); without it, every main bubble.
 */
export function bubbleHasSignals(spec: Pick<CanvasSpec, "story">, nodeId: string): boolean {
  return spec.story ? STORY_BUBBLES.has(nodeId) : true;
}
