/* X-40: a client's brand family, the brand names that count as the client's own brand in win
   figures (command.client_brand_family, applied at read time by public.ai_answer_reading_outcomes).
   IntoFocus staff edit it on /dashboard/brand-family. Pure helpers, safe in the browser. */

export const BRAND_FAMILY_PATH = "/dashboard/brand-family";

export type BrandFamilyRow = { brand: string; brand_key: string; added_by: string | null; added_at: string };

/** Lowercase, every run of other characters as one space: how the database matches spellings. */
export function brandKey(brand: string): string {
  return brand.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** A brand name as staff typed it, tidied, or null when it cannot be saved. */
export function cleanBrand(raw: string): string | null {
  const brand = raw.replace(/\s+/g, " ").trim();
  if (brand.length < 1 || brand.length > 80 || brandKey(brand) === "") return null;
  return brand;
}
