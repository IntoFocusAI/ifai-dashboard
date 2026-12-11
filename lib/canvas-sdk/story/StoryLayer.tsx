"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { StoryColumn, StoryPill } from "@/lib/canvas-sdk/story/StoryColumn";
import { useStoryLeave } from "@/lib/canvas-sdk/story/useStoryLeave";
import { useStoryOpen, useStoryRest } from "@/lib/canvas-sdk/story/useStoryRest";
import type { CanvasSpec, CanvasStory } from "@/lib/canvas-sdk/types";
import { storyForBubble } from "@/lib/story/types";

const ACTIONS_KEY = "ifai-story-actions";

/**
 * The three-action setting (spec decision 5): one action by default; three compact rows when the
 * page opens with ?story_actions=3 (remembered per viewer) so Brian Magazu can compare the two.
 * ?story_actions=1 returns to one. The Combo layout reads the same setting.
 */
export function useActionCount(): 1 | 3 {
  const [count, setCount] = useState<1 | 3>(1);
  useEffect(() => {
    // The address wins over the stored choice, whatever other parameters it carries; storage only remembers it.
    const asked = new URLSearchParams(window.location.search).get("story_actions");
    let stored: string | null = null;
    try {
      if (asked === "1" || asked === "3") window.localStorage.setItem(ACTIONS_KEY, asked);
      stored = window.localStorage.getItem(ACTIONS_KEY);
    } catch {
      // Storage blocked: the address alone decides, for this page.
    }
    const choice = asked === "1" || asked === "3" ? asked : stored;
    // The address and storage are only known in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCount(choice === "3" ? 3 : 1);
  }, []);
  return count;
}

type Props = {
  spec: CanvasSpec;
  story: CanvasStory;
  /** Balanced, panel hidden, no tour, map layout. */
  shown: boolean;
  /** The data spoke whose story the column shows, kept after the hover ends; null is Summary. */
  spokeBubbleId: string | null;
  /** A data spoke is hovered or focused now (its satellites show, the map is slid). */
  hovering: boolean;
  /** The hover ended: the map slides back; the column keeps the story. */
  onLeaveSpoke: () => void;
  /** Escape: the column returns to Summary. */
  onReset: () => void;
  viewportRef: RefObject<HTMLDivElement | null>;
  setRestOffset: (x: number) => void;
  frameOverview: () => void;
  frameOverviewInstant: () => void;
  onOpen: (spokeId: string, subTab?: string) => void;
};

/** ST-01: the story column on Balanced, or its folded pill, and the map's rest pan beside it. */
export function StoryLayer({ spec, story, shown, spokeBubbleId, hovering, onLeaveSpoke, onReset, viewportRef, setRestOffset, frameOverview, frameOverviewInstant, onOpen }: Props) {
  const [open, toggle] = useStoryOpen();
  const actionCount = useActionCount();
  const id = storyForBubble(spokeBubbleId);
  useStoryRest({ spec, viewportRef, setRestOffset, open: shown ? open : false, atRest: shown && !hovering, frameOverview, frameOverviewInstant });
  useStoryLeave({ hovering: shown && hovering, kept: shown && id !== "summary", onLeave: onLeaveSpoke, onReset });
  const fold = useCallback(() => toggle(), [toggle]);
  if (!shown || open === null) return null;
  if (!open) return <StoryPill onOpen={toggle} />;
  const { stories, ...slots } = story;
  return <StoryColumn story={stories[id]} slots={slots} actionCount={actionCount} onFold={fold} onOpen={onOpen} />;
}
