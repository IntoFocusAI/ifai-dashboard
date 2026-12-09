import { unstable_cache } from "next/cache";
import { loadCanvasMismatchCounts } from "@/lib/canvasData";
import { runWithClient, runWithDataSource } from "@/lib/client/server-client";
import type { DataSource } from "@/lib/client/settings-schema";
import type { MismatchCounts } from "@/lib/findability/listing-catalog-category";
import { runWithViewerToken } from "@/lib/supabase/server-viewer-token";

/** How long one login's counts for one brand are reused: the views change once a day at most. */
export const MISMATCH_COUNTS_REVALIDATE_SECONDS = 600;

/**
 * The cache key: the brand and the signed-in user, so no login ever reads another's entry, and a
 * staff data-source override (core migration Phase 6), so core and current counts never mix.
 */
export function mismatchCountsCacheKey(clientKey: string, userId: string, dataOverride: DataSource | null = null): string[] {
  const key = ["category-mismatch-counts", "v1", clientKey, userId];
  return dataOverride ? [...key, `data:${dataOverride}`] : key;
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
  dataOverride: DataSource | null = null,
): Promise<MismatchCounts | null> {
  if (!token) return null;
  const read = unstable_cache(
    () =>
      runWithViewerToken(token, () =>
        runWithDataSource(dataOverride, () =>
          runWithClient(clientKey, async () => {
            const counts = await loadCanvasMismatchCounts();
            if (!counts) throw new CountsUnavailable();
            return counts;
          }),
        ),
      ),
    mismatchCountsCacheKey(clientKey, userId, dataOverride),
    { revalidate: MISMATCH_COUNTS_REVALIDATE_SECONDS },
  );
  try {
    return await read();
  } catch (error) {
    if (error instanceof CountsUnavailable) return null;
    throw error;
  }
}
