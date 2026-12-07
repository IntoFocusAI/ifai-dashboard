import { DEFAULT_FRAME, type Attributes } from "@/lib/battery-builder/render";
import type { BuilderVariable } from "@/lib/battery-builder/generate";

/**
 * Builder starting points, the same for every client (A-08, X-35). One per question category the
 * client's own questions use, plus any category staff type. Every detail is one any consumer brand's
 * shopper has (experience, budget, priority, who it's for, how they'll use it); staff add values and
 * details for the category on the page. No client, product or vertical wording lives here.
 */
export type BuilderPreset = {
  /** Question category the new questions are saved under. */
  category: string;
  label: string;
  /** The product as the question names it: "work lights" for category work_lights. */
  item: string;
  personaNoun: string;
  variables: BuilderVariable[];
  baseline: Attributes;
  tested: string[];
};

const questionStyle: BuilderVariable = {
  name: "question_style",
  label: "Question style",
  slot: "frame",
  template: "{value}",
  values: [DEFAULT_FRAME, "Which brand makes the best {request}?", "I'm looking for {a_request}. What is the best one to buy?"],
};

/** Category key as words: "work_lights" → "work lights". */
export function categoryWords(category: string): string {
  return category.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function genericVariables(): BuilderVariable[] {
  return [
    { ...questionStyle, values: [...questionStyle.values] },
    { name: "experience", label: "Experience", slot: "persona", template: "{value}", values: ["first-time", "experienced", "professional"] },
    {
      name: "budget",
      label: "Budget",
      slot: "constraint",
      template: "{value}",
      values: ["under $50", "under $100", "under $250", "under $500", "with no budget limit"],
    },
    {
      name: "priority",
      label: "Top priority",
      slot: "clause",
      template: "cares most about {value}",
      values: ["value for money", "durability", "ease of use", "quality"],
    },
    { name: "use", label: "Use", slot: "clause", template: "plans to use it for {value}", values: [] },
    {
      name: "who_for",
      label: "Who it's for",
      slot: "context",
      template: "{value}",
      values: ["It's a gift.", "It's for my teenager.", "It's for my parents."],
    },
  ];
}

/** One generic preset for a category. */
export function presetFor(category: string): BuilderPreset {
  const words = categoryWords(category);
  return {
    category,
    label: words.charAt(0).toUpperCase() + words.slice(1),
    item: words,
    personaNoun: "shopper",
    variables: genericVariables(),
    baseline: { question_style: DEFAULT_FRAME, experience: "first-time" },
    tested: ["experience", "budget"],
  };
}

/** Presets for a client's own categories, A to Z. */
export function presetsFor(categories: readonly string[]): BuilderPreset[] {
  return [...new Set(categories.map((c) => c.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(presetFor);
}
