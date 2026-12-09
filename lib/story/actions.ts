/**
 * ST-01 actions: the story's best-ranked items in the one central order (Action Items). Summary
 * leads with position 1. A spoke shows its own best-ranked items; when one of them is Action Items
 * #1 it moves to the spoke's next item, so no action appears in two stories (spec section 3).
 */

import type { PriorityItem } from "@/lib/canvas-sdk/types";
import type { StoryAction } from "@/lib/story/types";

/** How many actions a story keeps: one shows by default, three behind the setting. */
export const STORY_ACTIONS_MAX = 3;

function toAction(item: PriorityItem, rank: number): StoryAction {
  const tone = item.severity === "critical" ? "danger" : item.severity === "high" ? "warning" : "neutral";
  return {
    id: item.id,
    rank,
    title: item.title,
    context: item.impact ?? item.why,
    tone,
    open: { spokeId: item.spokeId ?? "suggestions", subTab: item.subTab },
  };
}

/**
 * Summary (spokeId null): positions 1 to `count`. A spoke: its own items, leaving out the ones
 * Summary shows at that count, so no action appears in two stories.
 */
export function storyActions(items: readonly PriorityItem[], spokeId: string | null, count: 1 | 3): StoryAction[] {
  const ranked = items.map((item, index) => ({ item, rank: index + 1 }));
  const mine = spokeId === null ? ranked : ranked.filter(({ item, rank }) => item.spokeId === spokeId && rank > count);
  return mine.slice(0, count).map(({ item, rank }) => toAction(item, rank));
}

/** Both settings: one action (the default) and three compact rows. */
export function storyActionSets(items: readonly PriorityItem[], spokeId: string | null): { one: StoryAction[]; three: StoryAction[] } {
  return { one: storyActions(items, spokeId, 1), three: storyActions(items, spokeId, STORY_ACTIONS_MAX) };
}
