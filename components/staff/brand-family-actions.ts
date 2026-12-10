"use server";

import { revalidatePath } from "next/cache";
import { BRAND_FAMILY_PATH, cleanBrand } from "@/lib/client/brand-family-path";
import { getCommandSession } from "@/lib/command/session";
import { createClient } from "@/lib/supabase/server";

export type BrandFamilyResult = { ok: true } | { ok: false; message: string };

/** The database's own message when it explains the refusal; a plain retry line otherwise. */
function messageOf(error: { message?: string } | null, fallback: string): string {
  const text = error?.message ?? "";
  return /already in|not in the brand family|at least one brand|1 to 80/.test(text) ? text : fallback;
}

/**
 * Adds or removes one brand through public.client_brand_family_add / _remove. The page checks staff
 * before it renders; this checks again, and the database functions check a third time.
 */
export async function changeBrandFamily(
  clientKey: string,
  rawBrand: string,
  action: "add" | "remove",
): Promise<BrandFamilyResult> {
  const session = await getCommandSession();
  if (!session?.isIntoFocusAdmin) return { ok: false, message: "Only IntoFocus staff can edit the brand family." };
  const brand = cleanBrand(rawBrand);
  if (!brand) return { ok: false, message: "A brand name must be 1 to 80 characters and include a letter or digit." };
  const supabase = await createClient();
  const fn = action === "add" ? "client_brand_family_add" : "client_brand_family_remove";
  const { error } = await supabase.rpc(fn, { p_client_key: clientKey, p_brand: brand });
  if (error) return { ok: false, message: messageOf(error, `${brand} was not ${action === "add" ? "added" : "removed"}. Try again.`) };
  revalidatePath(BRAND_FAMILY_PATH);
  return { ok: true };
}
