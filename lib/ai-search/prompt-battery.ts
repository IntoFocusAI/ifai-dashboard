import { activeClientKey, getClientSettings, isClientKey, type ClientKey } from "@/lib/client/active-client";
import type { ClientBatteryPrompt } from "@/lib/client/settings-schema";

/**
 * Each client's prompt battery, as its battery table stores it (Fender: command.fmic_ai_prompts;
 * Ledlenser: ledlenser.ai_prompts, supabase/migrations/20261104170100_ledlenser_prompt_battery.sql).
 * The lists live in the client settings files (data/clients/<key>.json, prompt_battery), so a
 * browser holds only the lists of the clients its viewer may open (X-16, 30 Nov 2026).
 * History gaps are pairs from this battery that a run did not store.
 * A run whose stored wording differs is a question-set change, not a gap.
 * Wave 1 is the battery asked since 12 Oct 2026. Wave 2 joined in Nov 2026.
 * A run is only checked against the waves it asked, so a run from before wave 2 shows no wave 2 gaps.
 */

export const BATTERY_ENGINES = ["chatgpt", "gemini", "perplexity"] as const;

export type BatteryEngine = (typeof BATTERY_ENGINES)[number];

export type BatteryPrompt = ClientBatteryPrompt;

/** The client's own question list (decision 89). Empty when the client has none. */
export function clientBattery(client: ClientKey = activeClientKey()): readonly BatteryPrompt[] {
  if (!isClientKey(client)) return [];
  return getClientSettings(client).prompt_battery ?? [];
}

export function batteryPrompt(
  key: string | null | undefined,
  battery: readonly BatteryPrompt[] = clientBattery(),
): BatteryPrompt | null {
  if (!key) return null;
  return battery.find((prompt) => prompt.key === key) ?? null;
}

export type BatteryGap = {
  promptKey: string;
  engine: BatteryEngine;
  promptText: string;
  promptKind: BatteryPrompt["kind"];
};

type GapCall = {
  prompt_key?: string | null;
  prompt?: string | null;
  engine?: string | null;
  prompt_kind?: string | null;
};

/**
 * Question-engine pairs in the current battery that this run did not store.
 * Returns nothing when the stored wording is a different question set, so a
 * future wording change stays a boundary rather than a list of fake gaps.
 * Fact checks match by key only: a rotating key names a different product in each repeat.
 */
export function batteryGaps(calls: readonly GapCall[], battery: readonly BatteryPrompt[] = clientBattery()): BatteryGap[] {
  const present = new Set<string>();
  const waves = new Set<number>();
  for (const call of calls) {
    // API engines are not battery engines, so their calls neither fill nor open a gap.
    if (!BATTERY_ENGINES.includes((call.engine ?? "").toLowerCase() as BatteryEngine)) continue;
    const prompt = batteryPrompt(call.prompt_key, battery);
    if (!prompt) return [];
    if (call.prompt_kind !== "probe" && call.prompt && call.prompt !== prompt.text) return [];
    present.add(`${prompt.key}|${(call.engine ?? "").toLowerCase()}`);
    waves.add(prompt.wave ?? 1);
  }
  if (present.size === 0) return [];
  const gaps: BatteryGap[] = [];
  for (const prompt of battery) {
    if (!waves.has(prompt.wave ?? 1)) continue;
    for (const engine of BATTERY_ENGINES) {
      if (present.has(`${prompt.key}|${engine}`)) continue;
      gaps.push({ promptKey: prompt.key, engine, promptText: prompt.text, promptKind: prompt.kind });
    }
  }
  return gaps;
}
