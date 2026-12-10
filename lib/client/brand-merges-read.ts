/* Server read for the Brand merges section of the staff Brand family page (A-12). Never call from the
   browser: the reads run as the signed-in user (cookies), and public.ai_answer_brand_names and
   public.brand_alias_rules_list return rows only to IntoFocus staff and the client's own members. */

import { mergeReview, type AliasMerge, type AliasRuleKind, type BrandNameRow } from "@/lib/ai-search/brand-aliases";
import { createClient } from "@/lib/supabase/server";

export type BrandRuleRow = {
  id: number;
  client_key: string | null;
  rule: AliasRuleKind;
  brand: string;
  alias: string;
  added_by: string | null;
  added_at: string;
};

export type BrandMergesRead =
  | {
      ok: true;
      /** Rival merges as the dashboard counts them (automatic and staff rules). */
      merges: AliasMerge[];
      rules: BrandRuleRow[];
      /** Rival spellings that look like the client's own brand: never merged here, offered for the brand family. */
      ownNames: AliasMerge[];
    }
  | { ok: false; message: string };

export async function loadBrandMerges(clientKey: string): Promise<BrandMergesRead> {
  const failed = { ok: false as const, message: "Brand merges could not be read." };
  try {
    const supabase = await createClient();
    const [names, rules] = await Promise.all([
      supabase.rpc("ai_answer_brand_names", { p_client_key: clientKey }),
      supabase.rpc("brand_alias_rules_list", { p_client_key: clientKey }),
    ]);
    if (names.error || rules.error || !Array.isArray(names.data) || !Array.isArray(rules.data)) return failed;
    return { ok: true, ...mergeReview(names.data as BrandNameRow[], rules.data as BrandRuleRow[]), rules: rules.data as BrandRuleRow[] };
  } catch {
    return failed;
  }
}
