"use client";

import { TypeSelect } from "@/components/v3/prompts/TypeSelect";
import type { ReviewedQuestion } from "@/lib/battery-builder/generate";
import type { QuestionType } from "@/lib/prompts/question-types";

type Props = {
  questions: readonly ReviewedQuestion[];
  notes: readonly string[];
  selected: ReadonlySet<string>;
  /** The type each question is saved with: staff's pick, else the starting type. */
  typeOf: (q: ReviewedQuestion) => QuestionType;
  onType: (text: string, type: QuestionType) => void;
  onToggle: (text: string) => void;
  onSelect: (texts: string[]) => void;
};

export function QuestionList({ questions, notes, selected, typeOf, onType, onToggle, onSelect }: Props) {
  const fresh = questions.filter((q) => !q.duplicateOf);
  const already = questions.filter((q) => q.duplicateOf);

  return (
    <>
      <div className="bb-step-head">
        <h2>
          <span className="bb-step-num">3</span> Pick the questions to add, and set each one&apos;s type
        </h2>
        {fresh.length ? (
          <div className="bb-row-actions">
            <button type="button" className="bb-link" onClick={() => onSelect(fresh.map((q) => q.text))}>
              Select all
            </button>
            <button type="button" className="bb-link" onClick={() => onSelect([])}>
              Clear
            </button>
          </div>
        ) : null}
      </div>
      {notes.map((note) => (
        <p key={note} className="bb-note">
          {note}
        </p>
      ))}
      {fresh.length === 0 && notes.length === 0 ? <p className="bb-empty">Every question here is already in the battery. Try another detail.</p> : null}
      <ul className="bb-questions">
        {fresh.map((q) => (
          <li key={q.text} className="bb-q">
            <label className="bb-q-label">
              <input type="checkbox" checked={selected.has(q.text)} onChange={() => onToggle(q.text)} />
              <span>
                <span className="bb-q-text">{q.text}</span>
                <span className="bb-q-meta">
                  <span>{q.kind === "start" ? "Starting question" : q.change}</span>
                </span>
              </span>
            </label>
            <TypeSelect className="bb-q-type" value={typeOf(q)} onChange={(t) => onType(q.text, t)} label={`Type of “${q.text}”`} />
          </li>
        ))}
      </ul>
      {already.length ? (
        <details className="bb-already">
          <summary>{already.length} already in the battery</summary>
          <ul>
            {already.map((q) => (
              <li key={q.text}>
                <span className="bb-already-key">{q.duplicateOf}</span> {q.text}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
