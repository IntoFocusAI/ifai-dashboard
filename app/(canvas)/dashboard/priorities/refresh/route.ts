import { timingSafeEqual } from "node:crypto";
import { isClientKey, listClientKeys } from "@/lib/client/active-client";
import { runWithClient } from "@/lib/client/server-client";
import { getCommandSession } from "@/lib/command/session";
import { refreshPriorities, type RefreshMode, type RefreshResult } from "@/lib/priorities/refresh";
import { createClient } from "@/lib/supabase/server";
import { runWithViewerToken } from "@/lib/supabase/server-viewer-token";

export const dynamic = "force-dynamic";
/** A full rebuild reads what the Action Items CSV reads (14-17 s first, per client). */
export const maxDuration = 60;

function refused(message: string, status: number): Response {
  return Response.json({ ok: false, message }, { status, headers: { "cache-control": "no-store" } });
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Who the reads run as. A scheduled job or the publish step sends
 * `Authorization: Bearer <PRIORITIES_REFRESH_SECRET>`; its reads then run with the service-role
 * key, because the client data is readable only by signed-in logins since the 23 Nov lockdown.
 * A signed-in staff user may also call it from the browser; their reads run as them.
 */
async function readerToken(request: Request): Promise<{ token: string } | { refusal: Response }> {
  const header = request.headers.get("authorization") ?? "";
  const secret = process.env.PRIORITIES_REFRESH_SECRET;
  if (header.startsWith("Bearer ")) {
    if (!secret || !sameSecret(header.slice(7), secret)) return { refusal: refused("Not allowed.", 401) };
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) return { refusal: refused("SUPABASE_SERVICE_ROLE_KEY is not set on the server.", 500) };
    // The reads send the key as a bearer token, which needs the JWT form of the key.
    if (key.startsWith("sb_")) return { refusal: refused("The service-role key must be the JWT (legacy) key for scheduled reads.", 500) };
    return { token: key };
  }
  const session = await getCommandSession().catch(() => null);
  if (!session?.isIntoFocusAdmin) return { refusal: refused("Only IntoFocus staff or the scheduled job may rebuild Priorities.", 403) };
  const { data } = await (await createClient()).auth.getSession();
  const token = data.session?.access_token;
  return token ? { token } : { refusal: refused("Log in again.", 401) };
}

/**
 * Rebuild the saved Priorities list (DRAFT). `?mode=full` (default) after an AI run publishes;
 * `?mode=list` hourly, from the saved AI inputs. `?client=<key>` for one client, else every client,
 * one after another. 200 when every client saved or had nothing to change, 502 otherwise.
 */
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const mode: RefreshMode = params.get("mode") === "list" ? "list" : "full";
  const named = params.get("client");
  if (named && !isClientKey(named)) return refused("Unknown client.", 400);
  const who = await readerToken(request);
  if ("refusal" in who) return who.refusal;

  const results: RefreshResult[] = [];
  for (const clientKey of named ? [named] : listClientKeys()) {
    results.push(
      await runWithViewerToken(who.token, () =>
        runWithClient(clientKey, () =>
          refreshPriorities(clientKey, mode).catch(
            (error: unknown): RefreshResult => ({
              ok: false,
              clientKey,
              requested: mode,
              message: error instanceof Error ? error.message : String(error),
              ms: 0,
            }),
          ),
        ),
      ),
    );
  }
  const ok = results.every((result) => result.ok);
  return Response.json({ ok, results }, { status: ok ? 200 : 502, headers: { "cache-control": "no-store" } });
}
