/* FDD C-05: the active client's own-brand words for the matchup rule, from data/clients/<key>.json
   (brand_name_terms, product_line_terms, lead_brand_label) and the answers' own picks. No client
   name in code (X-35). */

import { brandMention, brandTermPattern, isOwnBrandName, leadBrandNames } from "@/lib/ai-search/brand-words";
import { callOutcome } from "@/lib/ai-search/run-metrics";
import type { AiCallRow } from "@/lib/ai-search/types";
import { activeClientSettings } from "@/lib/client/active-client";
import {
  brandKey,
  headToHeadQuestions,
  noBrandTallies,
  pickerRivals,
  type BrandNames,
  type DetectionWords,
  type MatchupQuestion,
  type NoBrandTally,
  type PickerRival,
} from "@/lib/head-to-head/matchups";
import { namedBrands, type MatchupReading } from "@/lib/head-to-head/readings";

/** The client's own words: lead brands, brand_name_terms and product_line_terms. */
export function ownSideTerms(): string[] {
  const settings = activeClientSettings();
  return [...leadBrandNames(), ...settings.brand_name_terms, ...settings.product_line_terms];
}

/** True when a side names the client brand or one of its product lines. */
export function ownSideTest(): (side: string) => boolean {
  const brand = brandMention();
  const lines = brandTermPattern(activeClientSettings().product_line_terms);
  return (side) => brand.test(side) || (lines?.test(side) ?? false);
}

/**
 * The detection words for the window: every brand the calls recommend plus every brand the matchup
 * readings name; the family is the lead brands, any name that reads as the client's own, and any
 * brand an answer recommended as a win for the client (its brand family, applied by the reader).
 */
export function detectionWords(calls: readonly AiCallRow[], named: BrandNames): DetectionWords {
  const brands = named;
  const family = new Set(leadBrandNames().map(brandKey));
  for (const row of calls) {
    if (!row.primary_brand) continue;
    brands.add(row.primary_brand);
    const outcome = callOutcome(row);
    if (outcome === "fender_win" || outcome === "fender_win_disqualified") family.add(brandKey(row.primary_brand));
  }
  for (const key of brands.keys()) if (isOwnBrandName(brands.name(key))) family.add(key);
  return { isOwnSide: ownSideTest(), brands, family };
}

export type MatchupModel = {
  words: DetectionWords;
  questions: MatchupQuestion[];
  picker: PickerRival[];
  noBrand: NoBrandTally[];
};

/** Questions, rivals and the picker for the window's calls and the matchup readings (empty until read). */
export function matchupModel(calls: readonly AiCallRow[], readings: readonly MatchupReading[]): MatchupModel {
  const names = namedBrands(readings);
  const noBrand = noBrandTallies(calls, names);
  const words = detectionWords(calls, names);
  const questions = headToHeadQuestions(calls, words);
  return { words, questions, picker: pickerRivals(calls, questions, noBrand, names), noBrand };
}
