import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";

/**
 * Amazon required spec fields per Amazon product type (D-05). One list per product type serves
 * every client: a flashlight is FLASHLIGHT for every brand. The lists live only in the shared table
 * public.amazon_required_fields (migration 20261117150000, seeded with Brian Magazu's 17 Nov lists,
 * decision 100; launch on those lists, decision 221). Nothing here is kept by hand. A product type
 * with no rows has no list, and its listings read "Not available*" for required fields. After
 * launch, Amazon's product-type definitions fill the same table.
 */

/** The shared table, read with the public client by every client. */
export const AMAZON_REQUIRED_FIELDS_TABLE = "amazon_required_fields";

export const AMAZON_REQUIRED_FIELDS_COLUMNS =
  "product_type,product_type_label,field_id,alt_field_ids,label,sample_filled,sample_size,source_date";

export type AmazonRequiredFieldRow = {
  product_type: string | null;
  product_type_label: string | null;
  field_id: string | null;
  alt_field_ids: string[] | null;
  label: string | null;
  sample_filled: number | null;
  sample_size: number | null;
  source_date: string | null;
};

export type AmazonRequiredField = {
  /** The Amazon product-page field id the spec check stores. */
  field: string;
  /** Plain name for client copy. */
  label: string;
  /** Competitor listings in the sample that fill the field. */
  filled: number;
  /**
   * Other Amazon field ids that count as this same field: the field is filled when this id or any
   * of these is filled (decision 100: brightness and max lumens are one field).
   */
  alsoCounts?: readonly string[];
};

export type AmazonFieldList = {
  /** Amazon's product type, as Keepa reports it (product_type_name), upper case. */
  productType: string;
  /** Plain name for client copy, lower case ("guitars"). */
  label: string;
  /** Competitor listings sampled. */
  sampled: number;
  /** Day the competitor pages were read (ISO date). */
  sourceDate: string;
  /** Most-filled first. */
  fields: AmazonRequiredField[];
};

/** Product type to its list. A product type that is not a key has no list. */
export type AmazonFieldLists = ReadonlyMap<string, AmazonFieldList>;

export type AmazonFieldListsRead =
  | { phase: "loading" }
  /** The table read failed: required-field figures read Not available*, never another list. */
  | { phase: "unavailable" }
  | { phase: "ready"; lists: AmazonFieldLists };

/** Upper-case product type key, or null. */
export function productTypeKey(productType: string | null | undefined): string | null {
  const key = productType?.trim().toUpperCase();
  return key ? key : null;
}

/** Group the table rows into one list per product type, most-filled first (the table's order). */
export function fieldListsFromRows(rows: readonly AmazonRequiredFieldRow[]): Map<string, AmazonFieldList> {
  const lists = new Map<string, AmazonFieldList>();
  for (const row of rows) {
    const productType = productTypeKey(row.product_type);
    const field = row.field_id?.trim();
    if (!productType || !field) continue;
    const list = lists.get(productType) ?? {
      productType,
      label: row.product_type_label?.trim() || productType.toLowerCase().replace(/_/g, " "),
      sampled: Number(row.sample_size) || 0,
      sourceDate: row.source_date ?? "",
      fields: [],
    };
    const alsoCounts = (row.alt_field_ids ?? []).map((id) => id.trim()).filter((id) => id && id !== field);
    list.fields.push({
      field,
      label: row.label?.trim() || field,
      filled: Number(row.sample_filled) || 0,
      ...(alsoCounts.length ? { alsoCounts } : {}),
    });
    lists.set(productType, list);
  }
  for (const list of lists.values()) {
    list.fields.sort((a, b) => b.filled - a.filled || a.field.localeCompare(b.field));
  }
  return lists;
}

/** The list for an Amazon product type, or null when there is none. */
export function amazonFieldList(lists: AmazonFieldLists, productType: string | null | undefined): AmazonFieldList | null {
  const key = productTypeKey(productType);
  return key ? (lists.get(key) ?? null) : null;
}

/** Every id that counts as this field. */
export function requiredFieldIds(field: AmazonRequiredField): string[] {
  return [field.field, ...(field.alsoCounts ?? [])];
}

/** Competitor fill rate, 0 to 100. */
export function competitorFillPct(list: AmazonFieldList, field: AmazonRequiredField): number {
  return list.sampled > 0 ? (100 * field.filled) / list.sampled : 0;
}

type RequiredFieldsClient = {
  from: (table: string) => {
    select: (columns: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  };
};

/** Read the shared lists. A failed read is unavailable, never an empty set of lists. */
export async function loadAmazonFieldLists(client?: RequiredFieldsClient): Promise<AmazonFieldListsRead> {
  try {
    const supabase = client ?? (getPublicCanvasSupabase() as unknown as RequiredFieldsClient);
    const { data, error } = await supabase.from(AMAZON_REQUIRED_FIELDS_TABLE).select(AMAZON_REQUIRED_FIELDS_COLUMNS);
    if (error || !Array.isArray(data)) return { phase: "unavailable" };
    return { phase: "ready", lists: fieldListsFromRows(data as AmazonRequiredFieldRow[]) };
  } catch {
    return { phase: "unavailable" };
  }
}
