/**
 * ST-01 headlines (docs/st01-story-spec.md section 2; patterns approved by Brian Magazu, 8 Dec
 * 2026, wording his). No figure in a headline (decision 192). Rivals come only from the answers
 * (decision 210). Pure: brand words are passed in, never named in code (X-35).
 */

import type { CategoryLead } from "@/lib/ai-search/category-on-track";
import { strongestCategoryStanding, weakestCategoryStanding } from "@/lib/ai-search/category-standing";
import { MIN_COMPARABLE_RESOLVED } from "@/lib/ai-search/run-metrics";

/** The shopper words for a category until client settings carry a phrase (ST-04 decision 2). */
export const shoppers = (lead: Pick<CategoryLead, "label">) => `${lead.label} shoppers`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The Summary headline's pick: the widest clear loss and the widest clear win (ST-04, 10-answer floor). */
export type SummaryPick = { lost: CategoryLead | null; won: CategoryLead | null; comparable: number };

export function summaryPick(leads: readonly CategoryLead[]): SummaryPick {
  const lost = weakestCategoryStanding(leads).standing?.lead ?? null;
  const won = strongestCategoryStanding(leads).standing?.lead ?? null;
  const comparable = leads.filter((lead) => lead.status !== "not_available" && lead.resolved >= MIN_COMPARABLE_RESOLVED).length;
  return { lost, won, comparable };
}

/** The Summary headline: ST-04's states, figure-free. */
export function summaryHeadline(pick: SummaryPick, brand: string, anyAnswers: boolean): string {
  const { lost, won, comparable } = pick;
  if (!anyAnswers) return "No AI answers in this window yet.";
  if (comparable === 0) return "Early read: too few AI answers in any category to compare yet.";
  if (lost?.topRival) {
    const first = `AI sends ${shoppers(lost)} to ${lost.topRival.brand}.`;
    if (won) return `${first} ${capital(shoppers(won))} still get ${brand}.`;
    return comparable > 1 ? `${first} No category clearly goes to ${brand} yet.` : first;
  }
  if (won && comparable === 1) return `AI recommends ${brand} to ${shoppers(won)}.`;
  if (won) return `AI recommends ${brand} in every category we track.`;
  return "AI is split: no brand is recommended in most answers.";
}

/** Catalog Health: the largest dollar line, in plain words. */
export const CATALOG_COST_WORDS: Record<string, { words: string; verb: "cost" | "costs" }> = {
  out_of_stock: { words: "Out-of-stock days", verb: "cost" },
  buy_box: { words: "A held-back Buy Box", verb: "costs" },
  splintered: { words: "Splintered listings", verb: "cost" },
};

export function catalogHeadline(largestLine: string | null, brand: string): string {
  const cost = largestLine ? CATALOG_COST_WORDS[largestLine] : null;
  if (!cost) return `${brand}'s Amazon listings are selling as they should.`;
  return `${cost.words} ${cost.verb} ${brand} the most on Amazon.`;
}

/** AI Readiness: the weakest content area, the spoke's largest dollar line. */
export const READINESS_AREA_WORDS: Record<string, string> = {
  missing_specs: "Amazon specs",
  miscategorized: "Amazon product types",
  aplus: "A+ content",
  amazon_bullets: "Amazon bullets",
};

export function readinessHeadline(largestLine: string | null, brand: string): string {
  const area = largestLine ? READINESS_AREA_WORDS[largestLine] : null;
  if (!area) return `AI can read ${brand}'s product facts on Amazon.`;
  return `AI cannot read ${brand}'s ${area}.`;
}

/** AI Search Visibility: the site type AI cites most. Only the four types the spec names lead. */
export const SITE_TYPE_WORDS: Record<string, string> = {
  retailer: "stores",
  editorial: "guides and blogs",
  community: "forums",
};

export function searchHeadline(topClass: string | null, brand: string, site: string): string | null {
  if (!topClass) return null;
  if (topClass === "fender_owned") return `AI learns about ${brand} mostly from ${site}.`;
  const words = SITE_TYPE_WORDS[topClass];
  return words ? `AI learns about ${brand} mostly from ${words}, not ${site}.` : null;
}

/**
 * Competitive Radar: the rival AI recommends most often in unbranded answers (A-12 readings).
 * Shortened to fit three lines at 18 and 19 px (Brian Magazu, 10 Dec 2026; draft wording his).
 */
export function radarHeadline(rival: string | null, brand: string, guides: boolean): string {
  if (!rival) return `AI recommends no rival in place of ${brand}.`;
  if (guides) return `AI recommends ${rival} most in place of ${brand}, through guides ${brand} is missing from.`;
  return `${rival} is the brand AI recommends most in place of ${brand}.`;
}
