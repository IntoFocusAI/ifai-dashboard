"use client";

import "@/components/combo/story/combo-story.css";
import { StoryColumn } from "@/lib/canvas-sdk/story/StoryColumn";
import { useActionCount } from "@/lib/canvas-sdk/story/StoryLayer";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { STORY_BUBBLE, type StoryId } from "@/lib/story/types";

type Open = (spokeId: string, subTab?: string) => void;

/** The map's hub opens Summary; every other spoke's story is the one its main bubble shows. */
const HUB_SPOKE = "hub";

/** The story a spoke page shows: Summary for the hub, else the story whose bubble opens this spoke. */
export function storyIdForSpoke(spec: CanvasSpec, spokeId: string): StoryId | null {
  if (spokeId === HUB_SPOKE) return "summary";
  const hit = (Object.entries(STORY_BUBBLE) as [Exclude<StoryId, "summary">, string][]).find(
    ([, bubbleId]) => spec.nodes?.find((node) => node.id === bubbleId)?.spokeId === spokeId,
  );
  return hit?.[0] ?? null;
}

/** The four spoke stories in the map's reading order, for the overview's "By area" grid. */
export const AREA_STORIES: Exclude<StoryId, "summary">[] = ["retail", "aeo", "specs", "competitors"];

type Props = { spec: CanvasSpec; storyId: StoryId; onOpen: Open; className?: string };

/**
 * ST-01's story for the Combo layout: the map's own StoryColumn (same figures, tooltips, focal
 * card, dollar, action, Need help? expert row), drawn in the page flow instead of over the map.
 * The fold control is hidden here; it belongs to the map.
 */
export function ComboStory({ spec, storyId, onOpen, className = "" }: Props) {
  const actionCount = useActionCount();
  if (!spec.story) return null;
  const { stories, ...slots } = spec.story;
  const story = stories[storyId];
  if (!story) return null;
  return (
    <div className={`combo-story ${className}`.trim()} data-combo-story={storyId}>
      <StoryColumn story={story} slots={slots} actionCount={actionCount} onFold={() => {}} onOpen={onOpen} />
    </div>
  );
}
