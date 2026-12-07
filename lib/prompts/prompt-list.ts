import { loadQuestions, type EditablePrompt } from "@/lib/ai-search/prompt-editor";
import { activeClientKey } from "@/lib/client/active-client";

/**
 * The question list for the brand on screen, read the same way for every client from the shared
 * store (public.client_questions_list, FDD A-08). Clients see it view-only (decision 99); IntoFocus
 * staff can also edit wording and type in the Prompts bubble (decision 209).
 */
export type PromptList = { prompts: EditablePrompt[] };

export const PROMPT_LIST_UNREADABLE = "The prompt list could not be read.";

const ROTATING_SLOT = /^Rotating catalog fact check slot ([A-Z]): question per run in \S+$/;

/**
 * The wording the Prompts list and its CSV show. A rotating fact-check slot stores an internal note
 * ("... question per run in command.fmic_ai_probe_plan"); the screen shows it in plain words. The
 * stored text is unchanged.
 */
export function promptDisplayText(text: string): string {
  const slot = ROTATING_SLOT.exec(text.trim());
  return slot ? `Rotating catalog fact check, slot ${slot[1]}: a different catalog product each run` : text;
}

export async function loadPromptList(): Promise<PromptList> {
  try {
    return { prompts: await loadQuestions(activeClientKey()) };
  } catch {
    throw new Error(PROMPT_LIST_UNREADABLE);
  }
}
