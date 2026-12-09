import { getClientSettings } from "@/lib/client/active-client";
import type { ClientSettings } from "@/lib/client/settings-schema";
import { loadClientAccess } from "@/lib/command/my-clients";
import { getCommandSession } from "@/lib/command/session";
import type { CommandSession } from "@/lib/command/types";

/**
 * The settings of every client the signed-in viewer may open (staff: all), for the browser. None
 * when signed out. The default client's is_default stays only when the viewer may open it.
 */
export async function viewerClientSettings(
  known?: CommandSession | null,
): Promise<ClientSettings[]> {
  const session = known !== undefined ? known : await getCommandSession().catch(() => null);
  if (!session) return [];
  const access = await loadClientAccess(session).catch(() => ({ kind: "none" as const }));
  if (access.kind === "none") return [];
  return access.clients.map((c) => getClientSettings(c.clientKey));
}
