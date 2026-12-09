import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { activeClientSettings } from "@/lib/client/active-client";
import { aliasingFetch } from "@/lib/client/column-aliases";
import { coreReadFetch } from "@/lib/client/core-read";
import { activeDataSource } from "@/lib/client/data-source";
import { viewerAccessToken } from "@/lib/supabase/viewer-token";

let publicClient: SupabaseClient | null = null;
/** One client per brand schema, so a server process serving two brands never reuses another's. */
const brandClients = new Map<string, SupabaseClient>();

function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or PUBLISHABLE_KEY).",
    );
  }
  return { url, key };
}

/**
 * Browser-safe client for the read-only `public` schema: Fender's canvas_* views,
 * plus the shared set-aside views and functions that every client uses.
 */
export function getPublicCanvasSupabase(): SupabaseClient {
  if (publicClient) return publicClient;
  const { url, key } = env();
  // accessToken sends the signed-in viewer's token, so row-level security knows who reads.
  publicClient = createClient(url, key, { accessToken: viewerAccessToken });
  return publicClient;
}

/**
 * Browser-safe client for the active brand's read-only canvas_* views, from its settings record.
 * Fender reads `public` with the dashboard's column names. A brand whose views use brand-neutral
 * column names (Ledlenser, schema `ledlenser`) has them translated to the names the dashboard uses.
 *
 * When the brand reads core (data_source "core", or a staff override; lib/client/data-source.ts),
 * reads of core_read's canvas views go to core_read filtered to this brand, and everything else
 * (functions, other tables) still goes to the brand's own schema (lib/client/core-read.ts).
 */
export function getCanvasSupabase(): SupabaseClient {
  const settings = activeClientSettings();
  const { data_schema: schema, column_naming: naming, client_key: clientKey } = settings;
  const source = activeDataSource();
  if (source === "legacy" && schema === "public" && naming === "fender") return getPublicCanvasSupabase();
  const cacheKey = source === "core" ? `core:${clientKey}:${schema}:${naming}` : `${schema}:${naming}`;
  const cached = brandClients.get(cacheKey);
  if (cached) return cached;
  const { url, key } = env();
  const legacyFetch = naming === "neutral" ? aliasingFetch() : (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init);
  const fetchFor = source === "core" ? coreReadFetch(clientKey, legacyFetch) : naming === "neutral" ? legacyFetch : undefined;
  const client = createClient(url, key, {
    accessToken: viewerAccessToken,
    db: { schema },
    ...(fetchFor ? { global: { fetch: fetchFor } } : {}),
  }) as unknown as SupabaseClient;
  brandClients.set(cacheKey, client);
  return client;
}
