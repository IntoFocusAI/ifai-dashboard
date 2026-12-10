import { unstable_cache } from "next/cache";
import { loadCanvasMismatchCounts } from "@/lib/canvasData";
import { runWithClient } from "@/lib/client/server-client";
import type { MismatchCounts } from "@/lib/findability/listing-catalog-category";
import { runWithViewerToken } from "@/lib/supabase/server-viewer-token";

/** How long one login's counts for one brand are reused: the views change once a day at most. */
export const MISMATCH_COUNTS_REVALIDATE_SECONDS = 600;

/** The cache key: the brand and the signed-in user, so no login ever reads another's entry. */
export function mismatchCountsCacheKey(clientKey: string, userId: string): string[] {
  return ["category-mismatch-counts", "v1", clientKey, userId];
}

/** Thrown inside the cache scope so a failed read is never stored. */
class CountsUnavailable extends Error {}

/**
 * D-12 counts for one brand, read as the signed-in viewer (row-level security applies) and kept
 * in the Next.js data cache per brand and user. The token is not part of the key: it changes
 * every hour for the same user, and the rows it opens do not. Null when the read failed or the
 * brand has no rules; a null is not cached.
 */
export async function cachedMismatchCounts(
  clientKey: string,
  userId: string,
  token: string | null,
): Promise<MismatchCounts | null> {
  if (!token) return null;
  const read = unstable_cache(
    () =>
      runWithViewerToken(token, () =>
        runWithClient(clientKey, async () => {
          const counts = await loadCanvasMismatchCounts();
          if (!counts) throw new CountsUnavailable();
          return counts;
        }),
      ),
    mismatchCountsCacheKey(clientKey, userId),
    { revalidate: MISMATCH_COUNTS_REVALIDATE_SECONDS },
  );
  try {
    return await read();
  } catch (error) {
    if (error instanceof CountsUnavailable) return null;
    throw error;
  }
}
