import type { Metadata } from "next";
import { ClientSettingsSeed } from "@/lib/client/ClientSettingsSeed";
import { viewerClientSettings } from "@/lib/client/viewer-clients";

export const metadata: Metadata = {
  title: "IntoFocus v3",
  description: "Brand intelligence canvas",
};

/** The browser gets only the clients this viewer may open; a signed-out visitor gets none. */
export default async function CanvasLayout({ children }: LayoutProps<"/">) {
  const clients = await viewerClientSettings();
  return (
    <div className="h-dvh">
      <ClientSettingsSeed clients={clients}>{children}</ClientSettingsSeed>
    </div>
  );
}
