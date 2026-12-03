import { activeClientKey } from "@/lib/client/active-client";
import type { MismatchCounts } from "@/lib/findability/listing-catalog-category";

/** The counts route (app/(canvas)/dashboard/category-mismatch-counts/route.ts) for one brand. */
export function mismatchCountsHref(clientKey: string): string {
  return `/dashboard/category-mismatch-counts?client=${encodeURIComponent(clientKey)}`;
}

/** The route's counts, or null when the body is not in their shape. */
export function parseMismatchCounts(body: unknown): MismatchCounts | null {
  const counts = (body as { counts?: Partial<MismatchCounts> } | null)?.counts;
  if (!counts || typeof counts !== "object") return null;
  const { likely, possible, listings, catalogRead, catalogName } = counts;
  const whole = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0;
  if (!whole(likely) || !whole(possible) || !whole(listings)) return null;
  if (typeof catalogRead !== "boolean" || typeof catalogName !== "string") return null;
  return { likely: likely!, possible: possible!, listings: listings!, catalogRead, catalogName };
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * D-12 counts for the page's brand: the cached server read first; when it fails, the same read
 * in the browser (`fallback`), so the plan item never goes missing because the route did.
 */
export async function readMismatchCounts(
  fallback: () => PromiseLike<MismatchCounts | null>,
  clientKey: string = activeClientKey(),
  fetcher: Fetch = (input, init) => fetch(input, init),
): Promise<MismatchCounts | null> {
  try {
    const response = await fetcher(mismatchCountsHref(clientKey), { credentials: "same-origin", cache: "no-store" });
    if (response.ok) {
      const counts = parseMismatchCounts(await response.json());
      if (counts) return counts;
    }
  } catch {
    // The route is unreachable: read in the browser below.
  }
  return fallback();
}
