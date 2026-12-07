"use client";

import { useState } from "react";
import { QuestionHistory } from "@/components/v3/prompts/QuestionHistory";
import { TypeSelect } from "@/components/v3/prompts/TypeSelect";
import { saveQuestion, setQuestionActive, type EditablePrompt } from "@/lib/ai-search/prompt-editor";
import type { ClientKey } from "@/lib/client/active-client";
import { WORDING_CHANGE_NOTE } from "@/lib/prompts/question-history";
import { isQuestionType, type QuestionType } from "@/lib/prompts/question-types";

type Props = {
  client: ClientKey;
  prompt: EditablePrompt;
  categories: readonly string[];
  /** Called after a save, remove or restore, so the list reads the store again. */
  onSaved: () => Promise<void>;
  onClose: () => void;
};

/**
 * IntoFocus staff edit one question's wording, category and type, or stop or restart asking it
 * (decision 209). The same panel and functions for every client. A rotating fact check's wording
 * is written from the catalog on every run, so only its type and category can change.
 */
export function QuestionEditPanel({ client, prompt, categories, onSaved, onClose }: Props) {
  const [text, setText] = useState(prompt.prompt_text);
  const [category, setCategory] = useState(prompt.category);
  const [type, setType] = useState<QuestionType | "">(isQuestionType(prompt.question_type) ? prompt.question_type : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [historyTick, setHistoryTick] = useState(0);
  const rotating = prompt.probe_mode === "rotating";
  const listId = `pe-cats-${prompt.prompt_key}`;
  const changed = text.trim() !== prompt.prompt_text || category.trim() !== prompt.category || type !== prompt.question_type;

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await action();
      await onSaved();
      setSaved(done);
      setHistoryTick((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pe-edit" data-question-edit={prompt.prompt_key}>
      <label className="pe-edit-field">
        <span>Wording</span>
        <textarea
          value={text}
          rows={3}
          disabled={rotating || busy}
          onChange={(e) => setText(e.target.value)}
          aria-label={`Wording of ${prompt.prompt_key}`}
        />
      </label>
      {rotating ? <p className="pe-edit-hint">This fact check asks about a different catalog product on every run, so its wording is not edited here.</p> : null}
      <div className="pe-edit-row">
        <label className="pe-edit-field">
          <span>Type</span>
          <TypeSelect value={type} onChange={setType} label={`Type of ${prompt.prompt_key}`} disabled={busy} />
        </label>
        <label className="pe-edit-field">
          <span>Category</span>
          <input value={category} list={listId} disabled={busy} onChange={(e) => setCategory(e.target.value)} aria-label={`Category of ${prompt.prompt_key}`} />
          <datalist id={listId}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>
      <p className="pe-edit-hint">A changed wording is asked from the next run. {WORDING_CHANGE_NOTE}</p>
      {error ? <p className="pe-edit-error" role="alert">{error}</p> : null}
      {saved ? <p className="pe-edit-saved" role="status">{saved}</p> : null}
      <div className="pe-edit-actions">
        <button
          type="button"
          className="pe-btn pe-btn-primary"
          disabled={busy || !changed || type === ""}
          onClick={() => void run(() => saveQuestion(client, prompt.prompt_key, text, category, type as QuestionType), "Saved as a new version.")}
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="pe-btn"
          disabled={busy}
          onClick={() =>
            void run(
              () => setQuestionActive(client, prompt.prompt_key, !prompt.active),
              prompt.active ? "Removed. It is not asked from the next run." : "Restored. It is asked from the next run.",
            )
          }
        >
          {prompt.active ? "Stop asking" : "Ask again"}
        </button>
        <button type="button" className="pe-btn" onClick={onClose} disabled={busy}>
          Close
        </button>
      </div>
      <details className="pe-edit-history">
        <summary>Change history</summary>
        <QuestionHistory client={client} promptKey={prompt.prompt_key} refresh={historyTick} />
      </details>
    </div>
  );
}
