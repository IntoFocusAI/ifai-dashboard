"use client";

import type { ReactNode } from "react";
import { seedBrowserReferences, type ReferenceFile } from "@/lib/ai-search/reference-sites";
import { seedBrowserClients } from "@/lib/client/registry";
import type { ClientSettings } from "@/lib/client/settings-schema";

/**
 * Hands the browser the settings of the clients this viewer may open, and the reference site lists
 * of their verticals, before any page under it renders. The server never ships the other clients'
 * settings or lists (X-16, 30 Nov 2026).
 */
export function ClientSettingsSeed({
  clients,
  references,
  children,
}: {
  clients: ClientSettings[];
  references: Record<string, ReferenceFile>;
  children: ReactNode;
}) {
  seedBrowserClients(clients);
  seedBrowserReferences(references);
  return <>{children}</>;
}
