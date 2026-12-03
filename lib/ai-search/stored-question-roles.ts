import { clientBattery } from "@/lib/ai-search/prompt-battery";
import type { ClientKey } from "@/lib/client/active-client";
import type { StoredQuestionRole } from "@/lib/client/settings-schema";

/**
 * Question roles a client's prompt battery stores. Ledlenser's battery records each prompt's
 * role in ledlenser.ai_prompts.analytical_intent
 * (supabase/migrations/20261104170100_ledlenser_prompt_battery.sql). The canvas views do not
 * return that column, so the roles are mirrored in the client's settings file (prompt_battery,
 * stored_role), keyed by the prompt's wording: an edited prompt no longer matches and falls back
 * to the text rules in question-role.ts.
 *
 * A battery that stores no role (Fender's) has none in its settings and keeps the text rules.
 * The durable source is the column itself, once the canvas views return it (Brian Watson).
 */
export type { StoredQuestionRole };

function wording(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

const cache = new WeakMap<object, ReadonlyMap<string, StoredQuestionRole>>();

function rolesOf(client: ClientKey): ReadonlyMap<string, StoredQuestionRole> {
  const battery = clientBattery(client);
  let roles = cache.get(battery);
  if (!roles) {
    const map = new Map<string, StoredQuestionRole>();
    for (const prompt of battery) if (prompt.stored_role) map.set(wording(prompt.text), prompt.stored_role);
    roles = map;
    cache.set(battery, roles);
  }
  return roles;
}

/** The role the client's battery stores for this wording, or null when it stores none. */
export function storedQuestionRole(client: ClientKey, prompt: string | null | undefined): StoredQuestionRole | null {
  if (!prompt) return null;
  return rolesOf(client).get(wording(prompt)) ?? null;
}
