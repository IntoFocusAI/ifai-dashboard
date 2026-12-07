/**
 * The five question types staff set on every question (Brian Magazu, 3 Dec 2026, decision 209).
 * Stored on command.client_questions.question_type with the battery's existing role names
 * (supabase/migrations/20261207160000_client_questions.sql), the same for every client.
 */
export const QUESTION_TYPES = [
  "unbranded_discovery",
  "branded_consideration",
  "brand_associated_discovery",
  "shopping_guidance",
  "product_fact",
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  unbranded_discovery: "Unbranded shopping",
  branded_consideration: "Branded consideration",
  brand_associated_discovery: "Brand-associated",
  shopping_guidance: "Shopping guidance",
  product_fact: "Product fact",
};

/** Plain definitions for the type tooltips. */
export const QUESTION_TYPE_HELP: Record<QuestionType, string> = {
  unbranded_discovery: "Asks what to buy without naming any brand. Counts in the Unbranded headline rate.",
  branded_consideration:
    "Names the brand, or the brand against a rival, and asks which suits a shopper's need. Counts in the Branded headline rate.",
  brand_associated_discovery: "Names one of the brand's product lines or models, but not the brand, and asks what to buy.",
  shopping_guidance: "Asks how to shop (how much to spend, what to look for), not which product to pick. Not counted as a win or loss.",
  product_fact: "Asks a fact about a product, such as a spec or what changed between models. Not counted as a win or loss.",
};

/** At most this many questions are asked per client (the save function refuses more). */
export const MAX_ACTIVE_QUESTIONS = 99;

export function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === "string" && (QUESTION_TYPES as readonly string[]).includes(value);
}

export function questionTypeLabel(value: string | null | undefined): string {
  return isQuestionType(value) ? QUESTION_TYPE_LABELS[value] : "Type not set";
}
