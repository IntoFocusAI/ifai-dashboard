import type { Metadata } from "next";
import { referenceFilesFor } from "@/lib/ai-search/reference-sites";
import { ClientSettingsSeed } from "@/lib/client/ClientSettingsSeed";
import { viewerClientSettings } from "@/lib/client/viewer-clients";

export const metadata: Metadata = {
  title: "IntoFocus v3",
  description: "Brand intelligence canvas",
};

/** The browser gets only the clients this viewer may open, and their verticals' site lists; a signed-out visitor gets none. */
export default async function CanvasLayout({ children }: LayoutProps<"/">) {
  const clients = await viewerClientSettings();
  return (
    <div className="h-dvh">
      <ClientSettingsSeed clients={clients} references={referenceFilesFor(clients.map((c) => c.vertical))}>
        {children}
      </ClientSettingsSeed>
    </div>
  );
}
