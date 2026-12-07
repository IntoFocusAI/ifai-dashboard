"use client";

import { useState } from "react";
import { TypeSelect } from "@/components/v3/prompts/TypeSelect";
import { headToHeadQuestion, NEED_EXAMPLES } from "@/lib/battery-builder/suggest-type";
import type { QuestionType } from "@/lib/prompts/question-types";

type Props = {
  category: string;
  disabled: boolean;
  /** Saves one question; resolves to the new key. Throws with the store's message. */
  onSave: (text: string, type: QuestionType) => Promise<string>;
};

/**
 * Type a question by hand, or build a head-to-head from two products and a shopper's need
 * (Brian Magazu, 3 Dec: manual entry, manual type, a need instead of a forced pick). The type has
 * no default here: staff pick it before the question can be saved.
 */
export function ManualQuestion({ category, disabled, onSave }: Props) {
  const [text, setText] = useState("");
  const [type, setType] = useState<QuestionType | "">("");
  const [ours, setOurs] = useState("");
  const [rival, setRival] = useState("");
  const [need, setNeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const h2h = headToHeadQuestion(ours, rival, need);

  async function save() {
    if (type === "") return;
    setBusy(true);
    setMessage(null);
    try {
      const key = await onSave(text, type);
      setMessage({ ok: true, text: `Added ${key}. The battery asks it from its next run.` });
      setText("");
      setType("");
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bb-step bb-step-wide bb-manual" aria-labelledby="bb-manual-title" data-manual-question="">
      <h2 id="bb-manual-title">
        <span className="bb-step-num">+</span> Type a question yourself
      </h2>
      <p className="bb-help">Saved under the category picked above ({category}). Pick its type before you add it.</p>
      <details className="bb-h2h">
        <summary>Build a head-to-head</summary>
        <p className="bb-hint">
          Name both products and the shopper&apos;s need, such as {NEED_EXAMPLES.map((n) => `“${n}”`).join(", ")}. A need gives the AI
          a reason to prefer one, instead of asking it to just pick.
        </p>
        <div className="bb-row">
          <label className="bb-field">
            <span>Brand product</span>
            <input value={ours} onChange={(e) => setOurs(e.target.value)} />
          </label>
          <label className="bb-field">
            <span>Rival product</span>
            <input value={rival} onChange={(e) => setRival(e.target.value)} />
          </label>
          <label className="bb-field">
            <span>For (the shopper&apos;s need)</span>
            <input value={need} onChange={(e) => setNeed(e.target.value)} placeholder="a beginner on a $300 budget" />
          </label>
        </div>
        <button
          type="button"
          className="bb-btn"
          disabled={!h2h}
          onClick={() => {
            if (!h2h) return;
            setText(h2h);
            setType("branded_consideration");
          }}
        >
          Use this question
        </button>
        {h2h ? <p className="bb-hint" data-h2h-preview="">{h2h}</p> : null}
      </details>
      <label className="bb-field">
        <span>Question</span>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label="Question wording" />
      </label>
      <div className="bb-row bb-manual-actions">
        <TypeSelect value={type} onChange={setType} label="Type of the typed question" />
        <button
          type="button"
          className="bb-btn bb-btn-primary"
          disabled={disabled || busy || type === "" || text.trim().length < 10}
          onClick={() => void save()}
        >
          {busy ? "Adding…" : "Add this question"}
        </button>
      </div>
      {message ? (
        <p className={`bb-banner ${message.ok ? "bb-banner-ok" : "bb-banner-error"}`} role="status">
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
