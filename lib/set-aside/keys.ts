import { activeClient } from "@/lib/client/active-client";

/** set_aside_clients key for the brand on screen: "fmic" or "ledlenser". Each client has a row in public.set_aside_clients. */
export function activeSetAsideClientKey(): string {
  return activeClient().setAsideKey;
}

/** Rows in public.set_aside_checks wired into the dashboard so far. */
export const SET_ASIDE_CHECKS = {
  commandCenterQueue: "command_center_queue",
  amazonSpecs: "amazon_specs",
  brandSiteSpecs: "brand_site_specs",
  listingContent: "listing_content",
  buyboxSuppression: "buybox_suppression",
  mapPricing: "map_pricing",
  outOfStock: "out_of_stock",
  /** R-15: ignore a listing's price match when the brand keeps the Amazon price. */
  priceMatch: "price_match",
} as const;

const QUEUE_KEY_MAX = 60;

/** A short stable hash, so two long ids cut to the same prefix keep different keys. */
function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Any to-do id as the entity key the set-aside check accepts: ^[a-z0-9-]{2,60}$. Priorities and the
 * Roadmap both write and read through this, so one item is one record. Ids already in that form
 * ("buybox-suppression", "map-leakage") are returned unchanged, so existing records keep working.
 */
export function queueItemKey(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug === id && slug.length >= 2 && slug.length <= QUEUE_KEY_MAX) return slug;
  const fitted = slug.length >= 2 ? slug : `item-${slug}`;
  if (fitted.length <= QUEUE_KEY_MAX) return fitted;
  return `${fitted.slice(0, QUEUE_KEY_MAX - 9).replace(/-+$/, "")}-${shortHash(id)}`;
}
