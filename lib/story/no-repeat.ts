/**
 * ST-01 no-repeat rule (docs/st01-story-spec.md section 3): a figure lives in one story only and
 * never repeats a visible map hero. Words may repeat (a rival or a category); figures may not.
 */

import type { Stories, StoryFigureKey } from "@/lib/story/types";
import { isPendingFigure } from "@/lib/pending-figure";

/** Each column figure's owner story, from the spec's matrix. */
export const FIGURE_OWNER: Record<StoryFigureKey, keyof Stories> = {
  "summary-lost-named-first": "summary",
  "summary-won-named-first": "summary",
  "summary-buy-box-holder": "summary",
  "summary-still-open": "summary",
  "summary-won-back": "summary",
  "retail-out-of-stock": "retail",
  "retail-out-of-stock-now": "retail",
  "retail-won-back": "retail",
  "retail-price-match": "retail",
  "retail-total": "retail",
  "specs-required-fields": "specs",
  "specs-fields-filled": "specs",
  "specs-aplus": "specs",
  "specs-total": "specs",
  "aeo-answers-with-sources": "aeo",
  "aeo-store-links": "aeo",
  "aeo-guide-links": "aeo",
  "aeo-top-site": "aeo",
  "aeo-total": "aeo",
  "competitors-top-rival": "competitors",
  "competitors-top-guide": "competitors",
};

/** The figure texts one story prints: evidence, dollar and action ranks are not figures (ranks repeat by design in Action Items). */
export function storyFigures(stories: Stories): Array<{ story: keyof Stories; key: StoryFigureKey; text: string }> {
  return (Object.keys(stories) as Array<keyof Stories>).flatMap((id) => {
    const story = stories[id];
    const rows = story.evidence.map((e) => ({ story: id, key: e.key, text: e.figure }));
    const dollar = story.dollar ? [{ story: id, key: story.dollar.key, text: story.dollar.figure }] : [];
    return [...rows, ...dollar];
  });
}

/** "379 of 633*" as the share a hero would print, "59.9%"; null for a figure with no N of M. */
export function shareOf(text: string): string | null {
  const m = /([\d,]+)\*? of ([\d,]+)/.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  const d = Number(m[2].replace(/,/g, ""));
  return d > 0 ? `${((n / d) * 100).toFixed(1)}%` : null;
}

/** A hero's share, "59.9%", from "59.9%*" or "+59.9%"; null for any other hero. */
export function heroShare(text: string): string | null {
  const m = /(\d+(?:\.\d+)?)%/.exec(text);
  return m ? `${Number(m[1]).toFixed(1)}%` : null;
}

/** True when an N of M figure is the same share a visible hero prints. */
export function repeatsHero(text: string, heroes: readonly string[]): boolean {
  const share = shareOf(text);
  return share != null && heroes.some((hero) => heroShare(hero) === share);
}

/** A figure's number part, for comparing with a hero: "104 of 1,727 answers" -> "104 of 1,727". */
const core = (text: string) => text.replace(/^in /, "").replace(/\s+[a-z].*$/i, "").trim();
const settled = (text: string) => !isPendingFigure(text) && !text.startsWith("Not available");

/**
 * Problems with the rule, empty when it holds: a key outside its owner story, a figure in two
 * stories, an action in two stories, or a figure equal to a visible hero's text.
 */
export function noRepeatProblems(stories: Stories, heroTexts: readonly string[], actionCount: 1 | 3 = 1): string[] {
  const problems: string[] = [];
  const figures = storyFigures(stories);
  for (const f of figures) if (FIGURE_OWNER[f.key] !== f.story) problems.push(`${f.key} shows in ${f.story}`);
  const seen = new Map<string, string>();
  for (const f of figures.filter((x) => settled(x.text))) {
    const text = core(f.text);
    const other = seen.get(text);
    if (other && other !== f.story) problems.push(`${text} shows in ${other} and ${f.story}`);
    seen.set(text, f.story);
  }
  const heroes = new Set(heroTexts.map((h) => h.trim()).filter(Boolean));
  for (const f of figures.filter((x) => settled(x.text))) {
    if (heroes.has(f.text.trim()) || heroes.has(core(f.text)) || repeatsHero(f.text, heroTexts)) problems.push(`${f.key} repeats a map hero (${f.text})`);
  }
  const actions = new Map<string, string>();
  for (const id of Object.keys(stories) as Array<keyof Stories>) {
    for (const action of actionCount === 1 ? stories[id].actions.one : stories[id].actions.three) {
      const other = actions.get(action.id);
      if (other) problems.push(`action ${action.id} shows in ${other} and ${id}`);
      actions.set(action.id, id);
    }
  }
  return problems;
}
