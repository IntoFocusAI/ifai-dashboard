/**
 * Which plan item's evidence button was clicked last, so the tab it opens can land on the part
 * that item is about (the D-12 item lands on the Potentially Miscategorized finding on Amazon
 * Specs). Priorities, Action Items and the Roadmap set it on every evidence click; a tab takes it
 * once, when its part has rendered. A landing not taken within LANDING_FRESH_MS is dropped, so a
 * later visit to the tab opens at the top as before.
 */

const LANDING_FRESH_MS = 15_000;

let pending: { id: string; at: number } | null = null;

export function landOnPlanItem(id: string): void {
  pending = { id, at: Date.now() };
}

/** True once, when the last evidence click was this item's and is still fresh. */
export function takePlanLanding(id: string): boolean {
  if (!pending || pending.id !== id) return false;
  const fresh = Date.now() - pending.at <= LANDING_FRESH_MS;
  pending = null;
  return fresh;
}
