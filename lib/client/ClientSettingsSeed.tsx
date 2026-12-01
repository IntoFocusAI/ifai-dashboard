"use client";

import type { ReactNode } from "react";
import { seedBrowserClients } from "@/lib/client/registry";
import type { ClientSettings } from "@/lib/client/settings-schema";

/**
 * Hands the browser the settings of the clients this viewer may open, before any page under it
 * renders. The server never ships the other clients' settings (X-16, 30 Nov 2026).
 */
export function ClientSettingsSeed({ clients, children }: { clients: ClientSettings[]; children: ReactNode }) {
  seedBrowserClients(clients);
  return <>{children}</>;
}
