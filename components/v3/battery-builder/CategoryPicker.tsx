"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { BuilderPreset } from "@/lib/battery-builder/presets";

/** The store's category rule: 1 to 40 lowercase letters, numbers, spaces, dashes or underscores. */
const CATEGORY = /^[a-z0-9][a-z0-9 _-]{0,39}$/;

type Props = {
  presets: readonly BuilderPreset[];
  current: string;
  onChoose: (category: string) => void;
  onAdd: (category: string) => void;
};

/** Step 1: the client's own question categories, plus a new one typed by staff. */
export function CategoryPicker({ presets, current, onChoose, onAdd }: Props) {
  const [draft, setDraft] = useState("");
  const value = draft.trim().toLowerCase();
  const valid = CATEGORY.test(value);

  return (
    <section className="bb-step bb-step-wide" aria-labelledby="bb-step-1">
      <h2 id="bb-step-1">
        <span className="bb-step-num">1</span> What is the shopper looking for?
      </h2>
      <div className="bb-cats" role="radiogroup" aria-labelledby="bb-step-1">
        {presets.map((p) => (
          <button
            key={p.category}
            type="button"
            role="radio"
            aria-checked={p.category === current}
            className={`bb-cat${p.category === current ? " is-on" : ""}`}
            onClick={() => onChoose(p.category)}
          >
            {p.label}
          </button>
        ))}
        <span className="bb-add-detail">
          <input
            value={draft}
            placeholder="New category"
            aria-label="New category"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && valid) {
                e.preventDefault();
                onAdd(value);
                setDraft("");
              }
            }}
          />
          <button
            type="button"
            className="bb-btn"
            disabled={!valid}
            onClick={() => {
              onAdd(value);
              setDraft("");
            }}
          >
            <Plus size={14} aria-hidden /> Add
          </button>
        </span>
      </div>
    </section>
  );
}
