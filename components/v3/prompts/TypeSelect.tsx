"use client";

import { QUESTION_TYPES, QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/prompts/question-types";

type Props = {
  value: QuestionType | "";
  onChange: (value: QuestionType) => void;
  /** Accessible name, e.g. "Type of p12". */
  label: string;
  className?: string;
  disabled?: boolean;
};

/** The five question types (decision 209), the same list on every screen and for every client. */
export function TypeSelect({ value, onChange, label, className, disabled }: Props) {
  return (
    <select
      className={className}
      value={value}
      aria-label={label}
      disabled={disabled}
      data-question-type-select=""
      onChange={(e) => onChange(e.target.value as QuestionType)}
    >
      {value === "" ? (
        <option value="" disabled>
          Pick a type
        </option>
      ) : null}
      {QUESTION_TYPES.map((t) => (
        <option key={t} value={t}>
          {QUESTION_TYPE_LABELS[t]}
        </option>
      ))}
    </select>
  );
}
