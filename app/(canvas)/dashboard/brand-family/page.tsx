import type { Metadata } from "next";
import { BrandFamilyView } from "@/components/staff/BrandFamilyView";
import { StaffOnlyNotice } from "@/components/staff/StaffOnlyNotice";
import { loadBrandFamily } from "@/lib/client/brand-family-read";
import { loadBrandMerges } from "@/lib/client/brand-merges-read";
import { CLIENT_PARAM, defaultClientKey, isClientKey } from "@/lib/client/active-client";
import { getCommandSession } from "@/lib/command/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Brand family · IntoFocus",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * IntoFocus staff only (X-40). Anyone else, a client user opening a forwarded link included, reads
 * "This page is for IntoFocus staff" and nothing is loaded (decision 85).
 */
export default async function BrandFamilyPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, params] = await Promise.all([getCommandSession().catch(() => null), searchParams]);
  const raw = params[CLIENT_PARAM];
  const client = isClientKey(raw) ? raw : defaultClientKey();
  if (!session?.isIntoFocusAdmin) return <StaffOnlyNotice client={client} title="Brand family" />;

  const [read, merges] = await Promise.all([loadBrandFamily(client), loadBrandMerges(client)]);
  return <BrandFamilyView client={client} read={read} merges={merges} />;
}
