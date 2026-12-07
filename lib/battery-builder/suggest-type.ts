import type { QuestionType } from "@/lib/prompts/question-types";

/**
 * The type the Builder starts a question on, from the client's own brand words in its settings
 * (brand_name_terms, portfolio_brands, product_line_terms). Staff can change it on every question
 * before saving; the saved type is what staff chose, never this guess.
 */
export type BrandWords = {
  /** The brand and its other brand names: "fender", "squier". */
  brands: readonly string[];
  /** Model and series names that point to the brand without naming it. */
  productLines: readonly string[];
};

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function names(text: string, words: readonly string[]): boolean {
  return words.some((w) => w.trim() && new RegExp(`\\b${escape(w.trim())}\\b`, "i").test(text));
}

const GUIDANCE = /\bhow much should\b|\bshould i spend\b|\bwhat (should i|to) look for\b/i;

export function suggestType(text: string, words: BrandWords): QuestionType {
  if (GUIDANCE.test(text)) return "shopping_guidance";
  if (names(text, words.brands)) return "branded_consideration";
  if (names(text, words.productLines)) return "brand_associated_discovery";
  return "unbranded_discovery";
}

/**
 * A head-to-head question that states the shopper's need instead of forcing a pick
 * (Brian Magazu, 3 Dec, decision 209): "A vs B for a beginner on a $500 budget".
 * Null until both sides and the need are given.
 */
export function headToHeadQuestion(ours: string, rival: string, need: string): string | null {
  const a = ours.trim();
  const b = rival.trim();
  const n = need.trim().replace(/^for\s+/i, "").replace(/[.?!]+$/, "");
  if (!a || !b || !n) return null;
  return `${a} vs ${b} for ${n}`;
}

/** Example needs shown under the head-to-head fields. */
export const NEED_EXAMPLES = ["a beginner", "someone on a $300 budget", "everyday use at home", "a gift"] as const;
