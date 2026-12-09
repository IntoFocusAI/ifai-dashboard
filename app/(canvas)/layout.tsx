import type { Metadata } from "next";
import { referenceFilesFor } from "@/lib/ai-search/reference-sites";
import { ClientSettingsSeed } from "@/lib/client/ClientSettingsSeed";
import { requestDataSourceOverride } from "@/lib/client/data-source-server";
import { viewerClientSettings } from "@/lib/client/viewer-clients";
import { getCommandSession } from "@/lib/command/session";
import { kindRulesForClients } from "@/lib/findability/category-mismatch-rules";

export const metadata: Metadata = {
  title: "IntoFocus v3",
  description: "Brand intelligence canvas",
};

/**
 * The browser gets only the clients this viewer may open, and their verticals' site lists and
 * category rules; a signed-out visitor gets none. Staff also get their ?data= comparison choice.
 */
export default async function CanvasLayout({ children }: LayoutProps<"/">) {
  const session = await getCommandSession().catch(() => null);
  const clients = await viewerClientSettings(session);
  const staff = Boolean(session?.isIntoFocusAdmin);
  const dataOverride = await requestDataSourceOverride(staff);
  return (
    <div className="h-dvh">
      <ClientSettingsSeed
        clients={clients}
        references={referenceFilesFor(clients.map((c) => c.vertical))}
        kindRules={kindRulesForClients(clients.map((c) => c.client_key))}
        dataSource={{ override: dataOverride, staff }}
      >
        {children}
      </ClientSettingsSeed>
    </div>
  );
}
