import type { ClientKey } from "@/lib/client/active-client";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import { getSessionSupabase } from "@/lib/supabase/session-client";
import type { QuestionType } from "@/lib/prompts/question-types";

/**
 * Every client's questions live in one store, command.client_questions, keyed by client
 * (supabase/migrations/20261207164408_client_questions.sql, FDD A-08). The same functions read and
 * write every client's list; nothing here depends on which client it is.
 *
 * Reads: public.client_questions_list(client) returns rows to IntoFocus staff and to the client's own
 * members only. Writes: public.client_question_save and client_question_set_active check
 * command.is_intofocus_admin() and run as the signed-in staff member.
 */
const staffSessionSupabase = getSessionSupabase;

/** One question, as public.client_questions_list returns it. */
export type EditablePrompt = {
  prompt_key: string;
  prompt_text: string;
  category: string;
  /** Null only for a row read before the store existed (tests, fixtures). */
  question_type: QuestionType | string | null;
  prompt_kind: "commercial" | "probe" | string;
  /** "rotating" fact checks are written from the catalog on each run; their wording cannot be edited. */
  probe_mode?: string | null;
  active: boolean;
  version_no?: number | null;
  /** When the current wording started; answers before it asked different words. */
  wording_since?: string | null;
  created_at: string | null;
  updated_at: string | null;
};

function errorText(error: { message?: string } | null): string {
  return error?.message ?? "Something went wrong. Try again.";
}

export async function loadQuestions(client: ClientKey): Promise<EditablePrompt[]> {
  const { data, error } = await getPublicCanvasSupabase().rpc("client_questions_list", { p_client_key: client });
  if (error) throw new Error(errorText(error));
  return (data ?? []) as EditablePrompt[];
}

/** Adds a question when `promptKey` is null; otherwise edits its wording, category and type. Returns the key. */
export async function saveQuestion(
  client: ClientKey,
  promptKey: string | null,
  promptText: string,
  category: string,
  questionType: QuestionType,
): Promise<string> {
  const { data, error } = await staffSessionSupabase().rpc("client_question_save", {
    p_client_key: client,
    p_prompt_key: promptKey,
    p_prompt_text: promptText,
    p_category: category,
    p_question_type: questionType,
  });
  if (error) throw new Error(errorText(error));
  return data as string;
}

/** Remove (false) stops asking a question; restore (true) asks it again. */
export async function setQuestionActive(client: ClientKey, promptKey: string, active: boolean): Promise<void> {
  const { error } = await staffSessionSupabase().rpc("client_question_set_active", {
    p_client_key: client,
    p_prompt_key: promptKey,
    p_active: active,
  });
  if (error) throw new Error(errorText(error));
}

/** The categories a client's questions use, A to Z. */
export function questionCategories(prompts: readonly Pick<EditablePrompt, "category">[]): string[] {
  return [...new Set(prompts.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
