"use client";

import type { ReactNode } from "react";
import { seedBrowserReferences, type ReferenceFile } from "@/lib/ai-search/reference-sites";
import { seedBrowserClients } from "@/lib/client/registry";
import type { ProductKindRules } from "@/lib/findability/category-mismatch";
import { seedBrowserKindRules } from "@/lib/findability/category-mismatch-rules";
import type { ClientSettings } from "@/lib/client/settings-schema";

/**
 * Hands the browser the settings of the clients this viewer may open, the reference site lists
 * of their verticals, and their Amazon Specs category rules (D-12), before any page under it renders. The server never ships the other clients'
 * settings or lists (X-16, 30 Nov 2026).
 */
export function ClientSettingsSeed({
  clients,
  references,
  kindRules,
  children,
}: {
  clients: ClientSettings[];
  references: Record<string, ReferenceFile>;
  kindRules: ProductKindRules[];
  children: ReactNode;
}) {
  seedBrowserClients(clients);
  seedBrowserReferences(references);
  seedBrowserKindRules(kindRules);
  return <>{children}</>;
}
