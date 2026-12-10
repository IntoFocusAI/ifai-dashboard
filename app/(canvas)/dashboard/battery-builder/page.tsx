import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffOnlyNotice } from "@/components/staff/StaffOnlyNotice";
import { BatteryBuilder } from "@/components/v3/battery-builder/BatteryBuilder";
import { CLIENT_PARAM, getClientSettings, parseClientKey } from "@/lib/client/active-client";
import { getCommandSession } from "@/lib/command/session";
import { loadClientAccess } from "@/lib/command/my-clients";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Build prompts · IntoFocus",
  description: "Build AI battery questions from shopper details",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * IntoFocus staff only (decision 99). Anyone else, a client user opening a forwarded link included,
 * reads "This page is for IntoFocus staff" and the builder is not loaded. The same session check
 * as Sites to review. The builder reads the active client's own questions and categories (A-08), so
 * nothing here depends on which client it is. The Client switcher offers the same brands the
 * dashboard's does (every client, for staff).
 */
export default async function BatteryBuilderPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, params] = await Promise.all([getCommandSession().catch(() => null), searchParams]);
  if (!session?.isIntoFocusAdmin) {
    const client = parseClientKey(params[CLIENT_PARAM]);
    return <StaffOnlyNotice client={client} title="Build prompts" />;
  }
  const access = await loadClientAccess(session);
  const switcherClients = (access.kind === "none" ? [] : access.clients).map((c) => ({
    clientKey: c.clientKey,
    name: getClientSettings(c.clientKey).display_name,
  }));
  return (
    <Suspense fallback={null}>
      <BatteryBuilder switcherClients={switcherClients} />
    </Suspense>
  );
}
