/* Server read for the staff Brand family page (X-40). Never call from the browser: the read runs
   as the signed-in user (cookies), and public.client_brand_family_list returns rows only to
   IntoFocus staff and the client's own members. */

import type { BrandFamilyRow } from "@/lib/client/brand-family-path";
import { createClient } from "@/lib/supabase/server";

export type BrandFamilyRead = { ok: true; rows: BrandFamilyRow[] } | { ok: false; message: string };

export async function loadBrandFamily(clientKey: string): Promise<BrandFamilyRead> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("client_brand_family_list", { p_client_key: clientKey });
    if (error || !Array.isArray(data)) return { ok: false, message: "The brand family could not be read." };
    return { ok: true, rows: data as BrandFamilyRow[] };
  } catch {
    return { ok: false, message: "The brand family could not be read." };
  }
}
