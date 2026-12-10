"use client";

import { ClientSwitcher } from "@/components/v3/live/ClientSwitcher";
import type { SwitcherClient } from "@/lib/auth/client-access";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { saveQuestion } from "@/lib/ai-search/prompt-editor";
import { generateQuestions, reviewQuestions, type DesignMode, type ReviewedQuestion } from "@/lib/battery-builder/generate";
import { presetFor, presetsFor, type BuilderPreset } from "@/lib/battery-builder/presets";
import { renderPrompt, type Attributes, type Slot } from "@/lib/battery-builder/render";
import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { MAX_ACTIVE_QUESTIONS, type QuestionType } from "@/lib/prompts/question-types";
import { ThemedMain } from "@/components/theme/ThemedMain";
import { AdvancedSettings } from "./AdvancedSettings";
import { CategoryPicker } from "./CategoryPicker";
import { DetailRow, type Detail } from "./DetailRow";
import { ManualQuestion } from "./ManualQuestion";
import { QuestionList } from "./QuestionList";
import { useQuestionStore } from "./useQuestionStore";
import "./battery-builder.css";

function toDetails(preset: BuilderPreset): Detail[] {
  return preset.variables.map((v) => ({ ...v, values: [...v.values], addedValues: [], custom: false }));
}

function slugName(label: string, taken: ReadonlySet<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "detail";
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}_${n}`;
  return name;
}

/** "Which brand makes the best {request}?" reads as "Which brand makes the best [product]?" on its chip. */
function styleLabel(value: string): string {
  return value.replaceAll("{a_request}", "a [product]").replaceAll("{request}", "[product]");
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

const FIRST = presetFor("general");

/**
 * Build questions from shopper details and save them, each with the type staff set, to the active
 * client's list. One page and one save path for every client (A-08, X-35): the starting points come
 * from the client's own question categories, never from a per-client file.
 */
export function BatteryBuilder({ switcherClients = [] }: { switcherClients?: readonly SwitcherClient[] }) {
  const params = useSearchParams();
  const store = useQuestionStore();
  const { client } = store;
  const backHref = `${DASHBOARD_PATH}${params.toString() ? `?${params.toString()}` : ""}`;

  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const presets = useMemo(() => presetsFor([...store.categories, ...extraCategories]), [store.categories, extraCategories]);
  const [presetCategory, setPresetCategory] = useState("");
  const preset: BuilderPreset = presets.find((p) => p.category === presetCategory) ?? presets[0] ?? FIRST;
  // Null follows the chosen category ("work lights" for work_lights); typing in Advanced sets it.
  const [itemOverride, setItem] = useState<string | null>(null);
  const item = itemOverride ?? preset.item;
  const [personaNoun, setPersonaNoun] = useState(FIRST.personaNoun);
  const [details, setDetails] = useState<Detail[]>(() => toDetails(FIRST));
  const [baseline, setBaseline] = useState<Attributes>(FIRST.baseline);
  const [tested, setTested] = useState<string[]>(FIRST.tested);
  const [mode, setMode] = useState<DesignMode>("one_at_a_time");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Record<string, QuestionType>>({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ added: string[]; error: string | null } | null>(null);

  function choosePreset(category: string) {
    const next = presetFor(category);
    setPresetCategory(category);
    setItem(null);
    setPersonaNoun(next.personaNoun);
    setDetails(toDetails(next));
    setBaseline(next.baseline);
    setTested(next.tested);
    setSelected(new Set());
    setTypes({});
    setResult(null);
  }

  function addCategory(category: string) {
    if (!presets.some((p) => p.category === category)) setExtraCategories((c) => [...c, category]);
    choosePreset(category);
  }

  function updateDetail(name: string, change: (d: Detail) => Detail) {
    setDetails((ds) => ds.map((d) => (d.name === name ? change(d) : d)));
  }

  function removeDetail(name: string) {
    setDetails((ds) => ds.filter((d) => d.name !== name));
    setTested((t) => t.filter((n) => n !== name));
    setBaseline((b) => {
      const next = { ...b };
      delete next[name];
      return next;
    });
  }

  function addDetail(label: string, slot: Slot) {
    const name = slugName(label, new Set(details.map((d) => d.name)));
    const template = slot === "clause" ? "wants {value}" : "{value}";
    setDetails((ds) => [...ds, { name, label, slot, template, values: [], addedValues: [], custom: true }]);
    setTested((t) => [...t, name]);
  }

  const product = { item, personaNoun };
  const generated = useMemo(
    () => generateQuestions({ item, personaNoun }, details, { mode, baseline, tested }),
    [item, personaNoun, details, mode, baseline, tested],
  );
  const reviewed: ReviewedQuestion[] = useMemo(
    () => reviewQuestions(generated.questions, store.existing, store.words),
    [generated, store.existing, store.words],
  );
  const startQuestion = renderPrompt(product, details, baseline);
  const typeOf = (q: ReviewedQuestion): QuestionType => types[q.text] ?? q.type;

  const chosen = reviewed.filter((q) => !q.duplicateOf && selected.has(q.text));
  const activeAfter = store.activeCount + chosen.length;
  const overLimit = activeAfter > MAX_ACTIVE_QUESTIONS;

  function toggle(text: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(text)) next.delete(text);
      else next.add(text);
      return next;
    });
  }

  async function refreshAfterSave() {
    try {
      await store.refresh();
    } catch (e) {
      store.setLoadError(errorText(e));
    }
  }

  async function addToBattery() {
    setSaving(true);
    setResult(null);
    const added: string[] = [];
    let error: string | null = null;
    // One at a time through the store's save, so each question gets its own key and version 1.
    for (const q of chosen) {
      try {
        added.push(await saveQuestion(client.key, null, q.text, preset.category, typeOf(q)));
      } catch (e) {
        error = errorText(e);
        break;
      }
    }
    setResult({ added, error });
    setSelected(new Set());
    await refreshAfterSave();
    setSaving(false);
  }

  async function saveTyped(text: string, type: QuestionType): Promise<string> {
    const key = await saveQuestion(client.key, null, text, preset.category, type);
    await refreshAfterSave();
    return key;
  }

  const rowFor = (d: Detail) => (
    <DetailRow
      key={d.name}
      detail={d}
      picked={baseline[d.name] ?? ""}
      tried={tested.includes(d.name)}
      valueLabel={d.slot === "frame" ? styleLabel : undefined}
      onPick={(value) => setBaseline((b) => ({ ...b, [d.name]: value }))}
      onToggleTry={() => setTested((t) => (t.includes(d.name) ? t.filter((n) => n !== d.name) : [...t, d.name]))}
      onAddValue={(value) =>
        updateDetail(d.name, (x) => (x.values.includes(value) ? x : { ...x, values: [...x.values, value], addedValues: [...x.addedValues, value] }))
      }
      onRemoveValue={(value) => {
        updateDetail(d.name, (x) => ({ ...x, values: x.values.filter((v) => v !== value), addedValues: x.addedValues.filter((v) => v !== value) }));
        setBaseline((b) => (b[d.name] === value ? { ...b, [d.name]: "" } : b));
      }}
      onRemoveDetail={() => removeDetail(d.name)}
    />
  );

  return (
    <ThemedMain className="bb-page profile-modal-theme-canvas" lightClass="is-light">
      <article className="bb-card" data-builder-client={client.key}>
        <header className="bb-header">
          <div>
            <h1>Build prompts</h1>
            <p className="bb-sub">Describe a shopper and get AI-search questions to add to {client.brandName}&apos;s battery.</p>
          </div>
          <div className="bb-header-actions">
            {/* Changing brand reloads this page for that brand, as on the dashboard. */}
            <ClientSwitcher clients={switcherClients} />
            <Link href={backHref} className="bb-back">
              <ArrowLeft size={14} aria-hidden /> <span>Dashboard</span>
            </Link>
          </div>
        </header>

        {store.loadError ? <div className="bb-banner bb-banner-error" role="alert">{store.loadError}</div> : null}
        {result ? (
          <div className={`bb-banner ${result.error ? "bb-banner-error" : "bb-banner-ok"}`} role="status">
            {result.added.length ? `Added ${result.added.join(", ")}. The battery asks them from its next run.` : null}
            {result.error ? ` Stopped: ${result.error}` : null}
          </div>
        ) : null}

        <CategoryPicker presets={presets} current={preset.category} onChoose={choosePreset} onAdd={addCategory} />

        <div className="bb-layout">
          <section className="bb-step" aria-labelledby="bb-step-2">
            <h2 id="bb-step-2">
              <span className="bb-step-num">2</span> Describe the shopper
            </h2>
            <p className="bb-help">Click a value to put it in the starting question. Turn on “Try each” to get one question per value.</p>
            <figure className="bb-start">
              <figcaption>Starting question</figcaption>
              <blockquote>{startQuestion}</blockquote>
            </figure>
            <ul className="bb-details">{details.filter((d) => d.slot !== "frame").map(rowFor)}</ul>
            <AdvancedSettings
              styleRows={details.filter((d) => d.slot === "frame").map(rowFor)}
              mode={mode}
              onMode={setMode}
              item={item}
              onItem={setItem}
              personaNoun={personaNoun}
              onPersonaNoun={setPersonaNoun}
              onAddDetail={addDetail}
            />
          </section>

          <section className="bb-step bb-questions-step" aria-label="Pick the questions to add">
            <QuestionList
              questions={reviewed}
              notes={generated.notes}
              selected={selected}
              typeOf={typeOf}
              onType={(text, type) => setTypes((t) => ({ ...t, [text]: type }))}
              onToggle={toggle}
              onSelect={(texts) => setSelected(new Set(texts))}
            />
          </section>
        </div>

        <footer className="bb-footer">
          <p className="bb-sub">
            <strong>{chosen.length} selected</strong>
            <span className={overLimit ? "bb-over" : undefined}>
              {" "}
              · {activeAfter} of {MAX_ACTIVE_QUESTIONS} questions asked
            </span>
          </p>
          <button
            className="bb-btn bb-btn-primary"
            disabled={saving || !store.loaded || chosen.length === 0 || overLimit}
            onClick={() => void addToBattery()}
          >
            {saving ? "Adding…" : chosen.length === 1 ? "Add 1 prompt" : `Add ${chosen.length} prompts`}
          </button>
        </footer>

        <ManualQuestion category={preset.category} disabled={!store.loaded || store.activeCount >= MAX_ACTIVE_QUESTIONS} onSave={saveTyped} />
      </article>
    </ThemedMain>
  );
}
