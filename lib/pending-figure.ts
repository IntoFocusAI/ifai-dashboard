/**
 * The one rule for a figure that is still being read (Worker 34.12). Every read that has not
 * answered yet carries this word in the figure slot of its spec, metric, slot or cell; the screen
 * never prints it. Renderers pass the value to `PendingFigure` (components/v3/live/PendingFigure.tsx),
 * or to `HeroLoadingMark` inside a map bubble, and the loading ring is drawn instead.
 * scripts/pending-figure-rule.test.ts fails a component that prints the word as a figure.
 */
export const PENDING_FIGURE_WORD = "Loading";

/** True for the pending word, alone or leading a worded state such as "Loading run". */
export function isPendingFigure(value: unknown): boolean {
  return typeof value === "string" && /^Loading\b/.test(value.trim());
}
