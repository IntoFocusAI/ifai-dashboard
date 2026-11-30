/* The client rule files for the Amazon Specs category mismatch (D-12): one JSON file per client in
   data/amazon-type-rules/, named by client_key. A browser bundle cannot list a folder, so each
   file is imported here by name. A client with no file has no rules, and the finding is not shown.
   validateKindRules lists every problem in a file, so a bad file fails the tests with a clear
   message. */

import fender from "../../data/amazon-type-rules/fender.json" with { type: "json" };
import ledlenser from "../../data/amazon-type-rules/ledlenser.json" with { type: "json" };
import type { ProductKindRules } from "@/lib/findability/category-mismatch";

const FILES: ReadonlyArray<{ source: string; raw: unknown }> = [
  { source: "data/amazon-type-rules/fender.json", raw: fender },
  { source: "data/amazon-type-rules/ledlenser.json", raw: ledlenser },
];

const LIST_FIELDS = ["amazon_types", "catalog_categories", "title_terms", "amazon_categories"] as const;

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
}

/** Every problem in one rule file; empty when the file is valid. */
export function validateKindRules(raw: unknown, source: string): string[] {
  const problems: string[] = [];
  const file = raw as Partial<ProductKindRules> | null;
  if (!file || typeof file !== "object") return [`${source}: not an object`];
  if (typeof file.client_key !== "string" || !file.client_key) problems.push(`${source}: client_key missing`);
  if (file.status !== "proposed" && file.status !== "approved") problems.push(`${source}: status must be proposed or approved`);
  if (typeof file.catalog_name !== "string" || !file.catalog_name) problems.push(`${source}: catalog_name missing`);
  if (!isStringList(file.title_cut_words)) problems.push(`${source}: title_cut_words must be a list of words`);
  if (!Array.isArray(file.kinds) || file.kinds.length === 0) return [...problems, `${source}: kinds missing`];
  const ids = new Set<string>();
  file.kinds.forEach((kind, index) => {
    const at = `${source}: kinds[${index}]`;
    if (typeof kind?.id !== "string" || !kind.id) problems.push(`${at}: id missing`);
    else if (ids.has(kind.id)) problems.push(`${at}: id ${kind.id} repeats`);
    else ids.add(kind.id);
    if (typeof kind?.label !== "string" || !kind.label) problems.push(`${at}: label missing`);
    for (const field of LIST_FIELDS) {
      if (!Array.isArray(kind?.[field]) || !(kind[field].length === 0 || isStringList(kind[field]))) {
        problems.push(`${at}: ${field} must be a list of strings`);
      }
    }
    if (!kind?.amazon_types?.length) problems.push(`${at}: amazon_types needs at least one type`);
    if (kind?.also_fits !== undefined && !isStringList(kind.also_fits)) problems.push(`${at}: also_fits must be a list of types`);
  });
  return problems;
}

let cache: Map<string, ProductKindRules> | null = null;

function ruleFiles(): Map<string, ProductKindRules> {
  if (cache) return cache;
  const rules = new Map<string, ProductKindRules>();
  for (const { source, raw } of FILES) {
    const problems = validateKindRules(raw, source);
    if (problems.length > 0) throw new Error(problems.join("\n"));
    const file = raw as ProductKindRules;
    rules.set(file.client_key, file);
  }
  cache = rules;
  return rules;
}

/** The client's rules, or null when the client has no rule file. */
export function kindRulesFor(clientKey: string): ProductKindRules | null {
  return ruleFiles().get(clientKey) ?? null;
}

/** Every rule file with its path, for tests. */
export function kindRuleFiles(): ReadonlyArray<{ source: string; raw: unknown }> {
  return FILES;
}
