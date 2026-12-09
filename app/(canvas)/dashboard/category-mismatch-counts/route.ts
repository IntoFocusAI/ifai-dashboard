import { chooseClient } from "@/lib/auth/client-access";
import { defaultClientKey } from "@/lib/client/active-client";
import { requestDataSourceOverride } from "@/lib/client/data-source-server";
import { loadClientAccess } from "@/lib/command/my-clients";
import { getCommandSession } from "@/lib/command/session";
import { cachedMismatchCounts } from "@/lib/findability/mismatch-counts-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" },
  });
}

/**
 * D-12: the Potentially Miscategorized counts the plan item ranks with, for one brand the
 * signed-in viewer may open. Read once on the server and reused for that login (see
 * cachedMismatchCounts), so the browser's canvas bundle does not page the spec view on every load.
 * Any failure answers 503 and the browser reads the counts itself.
 */
export async function GET(request: Request) {
  const session = await getCommandSession().catch(() => null);
  if (!session) return answer({ error: "Log in to read this." }, 401);
  const access = await loadClientAccess(session);
  const choice = chooseClient(access, new URL(request.url).searchParams.get("client"), defaultClientKey());
  if (!choice || choice.redirect) return answer({ error: "Not available for your login." }, 403);

  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? null;
  const dataOverride = await requestDataSourceOverride(session.isIntoFocusAdmin);
  try {
    const counts = await cachedMismatchCounts(choice.clientKey, session.userId, token, dataOverride);
    return counts ? answer({ counts }) : answer({ error: "The counts could not be read." }, 503);
  } catch {
    return answer({ error: "The counts could not be read." }, 503);
  }
}
