import type { ClientKey } from "@/lib/client/active-client";
import { questionTypeLabel } from "@/lib/prompts/question-types";
import { getSessionSupabase } from "@/lib/supabase/session-client";

/**
 * A question's versions (FDD A-08), from public.client_question_versions_list: IntoFocus staff only.
 * Every version is the whole question after one change, so each one is compared with the version
 * just before it: wording with wording, type with type.
 */
export type QuestionVersion = {
  prompt_key: string;
  version_no: number;
  action: "import" | "add" | "edit" | "remove" | "restore" | string;
  changed: string[];
  prompt_text: string;
  category: string;
  question_type: string;
  active: boolean;
  edited_at: string;
  edited_by_name: string | null;
};

export async function loadQuestionVersions(client: ClientKey, promptKey: string): Promise<QuestionVersion[]> {
  const { data, error } = await getSessionSupabase().rpc("client_question_versions_list", {
    p_client_key: client,
    p_prompt_key: promptKey,
  });
  if (error) throw new Error(error.message ?? "The change history could not be read.");
  return ((data ?? []) as QuestionVersion[]).sort((a, b) => b.version_no - a.version_no);
}

export type VersionChange = { field: string; before: string; after: string };

const ACTION_TEXT: Record<string, string> = {
  import: "Copied in from the old question list",
  add: "Added",
  remove: "Removed (no longer asked)",
  restore: "Asked again",
  edit: "Edited",
};

/** What one version changed against the version before it, field by field. */
export function versionChanges(version: QuestionVersion, previous: QuestionVersion | undefined): VersionChange[] {
  if (!previous) return [];
  const out: VersionChange[] = [];
  if (version.prompt_text !== previous.prompt_text) {
    out.push({ field: "Wording", before: previous.prompt_text, after: version.prompt_text });
  }
  if (version.question_type !== previous.question_type) {
    out.push({ field: "Type", before: questionTypeLabel(previous.question_type), after: questionTypeLabel(version.question_type) });
  }
  if (version.category !== previous.category) out.push({ field: "Category", before: previous.category, after: version.category });
  return out;
}

/** One line per version: "Version 3 · Edited: wording". */
export function versionTitle(version: QuestionVersion): string {
  const what = ACTION_TEXT[version.action] ?? version.action;
  const fields = version.action === "edit" && version.changed.length ? `: ${version.changed.join(", ")}` : "";
  return `Version ${version.version_no} · ${what}${fields}`;
}

/** Shown under a question whose wording changed: answers before it asked something else. */
export const WORDING_CHANGE_NOTE =
  "AI Search history compares answers to the same wording only, so answers given before this wording are kept apart.";
