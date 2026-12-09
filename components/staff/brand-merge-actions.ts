"use server";

import { revalidatePath } from "next/cache";
import type { AliasRuleKind } from "@/lib/ai-search/brand-aliases";
import { BRAND_FAMILY_PATH, cleanBrand } from "@/lib/client/brand-family-path";
import { getCommandSession } from "@/lib/command/session";
import { createClient } from "@/lib/supabase/server";

export type BrandMergeResult = { ok: true } | { ok: false; message: string };

const KNOWN = /already|brand family|1 to 80|no longer there|same brand/;

/**
 * Adds or removes one brand merge rule through public.brand_alias_rules_add / _remove (A-12). The page checks
 * staff before it renders; this checks again, and the database functions check a third time.
 */
export async function addBrandRule(
  clientKey: string,
  rule: AliasRuleKind,
  rawBrand: string,
  rawAlias: string,
  everyClient: boolean,
): Promise<BrandMergeResult> {
  const session = await getCommandSession();
  if (!session?.isIntoFocusAdmin) return { ok: false, message: "Only IntoFocus staff can edit brand merges." };
  const brand = cleanBrand(rawBrand);
  const alias = cleanBrand(rawAlias);
  if (!brand || !alias) return { ok: false, message: "A brand name must be 1 to 80 characters and include a letter or digit." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("brand_alias_rules_add", {
    p_client_key: clientKey,
    p_rule: rule,
    p_brand: brand,
    p_alias: alias,
    p_every_client: everyClient,
  });
  if (error) return { ok: false, message: KNOWN.test(error.message ?? "") ? error.message : "The rule was not saved. Try again." };
  revalidatePath(BRAND_FAMILY_PATH);
  return { ok: true };
}

export async function removeBrandRule(id: number): Promise<BrandMergeResult> {
  const session = await getCommandSession();
  if (!session?.isIntoFocusAdmin) return { ok: false, message: "Only IntoFocus staff can edit brand merges." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("brand_alias_rules_remove", { p_id: id });
  if (error) return { ok: false, message: KNOWN.test(error.message ?? "") ? error.message : "The rule was not removed. Try again." };
  revalidatePath(BRAND_FAMILY_PATH);
  return { ok: true };
}
