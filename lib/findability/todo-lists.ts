/**
 * D-02 to-do lists from the Findability recheck. Each listing is on at most one list, checked in
 * this order, so the three counts add without double counting:
 *
 * 1. Discontinued: the brand's site had a matched page for this listing on an earlier check
 *    (last_success_url is stored) and the latest check finished without a page
 *    (prior_success_latest_completed_not_found in canvas_spec_findability).
 * 2. Bundle with no page: the Amazon listing is a dealer bundle (retail read is_bundle) and the
 *    latest check found no matched page (No Defensible Page or Ambiguous match).
 * 3. No page: every other listing whose latest check finished without a page (No Defensible Page).
 *
 * Ambiguous matches that are not bundles stay in the Ambiguous match outcome: a page exists there,
 * and the fix is on that page.
 */

import { brandSite } from "@/lib/brand-copy";
import { findabilityOutcome, type FindabilityRow } from "@/lib/findability/outcomes";

export const FINDABILITY_TODO_KEYS = ["no_page", "discontinued", "bundle_no_page"] as const;

export type FindabilityTodoKey = (typeof FINDABILITY_TODO_KEYS)[number];

export const TODO_LABEL: Record<FindabilityTodoKey, string> = {
  no_page: "Products with no page",
  discontinued: "Discontinued products",
  bundle_no_page: "Bundles that can't be sold on your site",
};

/** What each list holds and the next step, for the label tooltip. */
export const TODO_DEFINITION: Record<FindabilityTodoKey, () => string> = {
  no_page: () =>
    `Amazon listings where the latest check finished without a matching page on ${brandSite()}. Next step: add the product page, or add this SKU as an option on the page it belongs to.`,
  discontinued: () =>
    `Amazon listings that matched a ${brandSite()} page on an earlier check, and that page is gone now. That usually means the product was discontinued. Next step: confirm, then retire the Amazon listing or point it to the replacement product.`,
  bundle_no_page: () =>
    `Dealer bundles on Amazon (the product sold with extras such as a strap, cable or case) with no matching page on ${brandSite()}. Shoppers and AI assistants can't buy or cite the bundle there. Next step: decide whether the bundle should have a page, or set it aside.`,
};

/** The list a listing belongs to, or null. Order: discontinued, bundle, no page. */
export function findabilityTodo(row: FindabilityRow): FindabilityTodoKey | null {
  const outcome = findabilityOutcome(row);
  const unmatched = outcome === "completed_not_found" || outcome === "ambiguous_candidate";
  if (!unmatched) return null;
  if (outcome === "completed_not_found" && (row.prior_success_latest_completed_not_found === true || Boolean(row.last_success_url?.trim()))) {
    return "discontinued";
  }
  if (row.dealer_bundle === true) return "bundle_no_page";
  if (outcome === "completed_not_found") return "no_page";
  return null;
}

export type TodoCounts = Record<FindabilityTodoKey, number>;

export function countTodos(rows: readonly FindabilityRow[]): TodoCounts {
  const counts: TodoCounts = { no_page: 0, discontinued: 0, bundle_no_page: 0 };
  for (const row of rows) {
    const key = findabilityTodo(row);
    if (key) counts[key] += 1;
  }
  return counts;
}

export function rowsForTodo(rows: readonly FindabilityRow[], key: FindabilityTodoKey): FindabilityRow[] {
  return rows.filter((row) => findabilityTodo(row) === key);
}
