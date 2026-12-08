// Test helper: small D-05 required-field lists and spec-check captures (decision 221).
import { fieldListsFromRows, type AmazonRequiredFieldRow } from "../../lib/findability/amazon-field-lists.ts";
import type { D05Capture, RequiredFieldInputs } from "../../lib/findability/required-field-coverage.ts";

const row = (product_type: string, field_id: string, label: string, sample_filled: number, alt: string[] = []): AmazonRequiredFieldRow => ({
  product_type,
  product_type_label: product_type === "GUITARS" ? "guitars" : "flashlights",
  field_id,
  alt_field_ids: alt,
  label,
  sample_filled,
  sample_size: 15,
  source_date: "2026-11-11",
});

/** GUITARS: neck, fretboard, color. FLASHLIGHT: brightness (or max lumens), runtime. */
export const TEST_LIST_ROWS: AmazonRequiredFieldRow[] = [
  row("GUITARS", "neck_material_type", "Neck", 15),
  row("GUITARS", "fretboard_material_type", "Fretboard", 14),
  row("GUITARS", "color", "Color", 13),
  row("FLASHLIGHT", "white_brightness", "Brightness", 15, ["light_output_maximum"]),
  row("FLASHLIGHT", "runtime", "Runtime", 12),
];

export const TEST_LISTS = fieldListsFromRows(TEST_LIST_ROWS);

/** What the spec check stores for a listing of `productType` whose page fills `filled`. */
export function d05Capture(productType: string, filled: readonly string[]): D05Capture {
  const list = TEST_LISTS.get(productType);
  if (!list) throw new Error(`no test list for ${productType}`);
  const fields: Record<string, string> = {};
  const missing: string[] = [];
  for (const field of list.fields) {
    const ids = [field.field, ...(field.alsoCounts ?? [])];
    const hit = ids.filter((id) => filled.includes(id));
    for (const id of hit) fields[id] = "x";
    if (hit.length === 0) missing.push(field.field);
  }
  return { product_type: productType, expected: list.fields.length, found: list.fields.length - missing.length, missing, fields };
}

/** Lists plus ASIN to product type. */
export function requiredInputs(types: Record<string, string>): RequiredFieldInputs {
  return { lists: TEST_LISTS, productTypes: new Map(Object.entries(types)) };
}
