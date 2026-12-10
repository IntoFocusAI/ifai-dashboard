"use client";

import { NeedHelpButton } from "@/components/v3/live/need-help/NeedHelpButton";
import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import type { StoryAction } from "@/lib/story/types";
import "@/components/v3/story/expert-row.css";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

/**
 * ST-07, slim: the account's IntoFocus expert on every story (Brian Magazu, 8 Dec 2026, answer 7).
 * "Ask {name}" sends the story's top action to the expert through the N-07 request. The name is
 * the account's settings field; with none, the row is left out. The optional expert_photo shows a round photo, else initials.
 */
export function ExpertRow({
  name,
  photo,
  action,
}: {
  name: string | null | undefined;
  photo?: string | null;
  action: StoryAction | null;
}) {
  if (!name) return null;
  const first = name.split(/\s+/)[0] ?? name;
  const path = action ? `${DASHBOARD_PATH}?spoke=${encodeURIComponent(action.open.spokeId)}` : DASHBOARD_PATH;
  return (
    <div className="story-expert" data-story-expert>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a 128px local file shown at 32px
        <img className="story-expert-photo" src={photo} alt={name} width={32} height={32} />
      ) : (
        <span className="story-expert-initials" aria-hidden>
          {initials(name)}
        </span>
      )}
      <span className="story-expert-who">
        <span className="story-expert-name">{name}</span>
        <span className="story-expert-role">your IntoFocus expert</span>
      </span>
      <NeedHelpButton
        actionId={action?.id ?? "story-column"}
        actionTitle={action?.title ?? "This week"}
        actionPath={path}
        className="story-expert-ask"
        label={`Ask ${first}`}
      />
    </div>
  );
}
