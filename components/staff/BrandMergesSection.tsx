"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { changeBrandFamily } from "@/components/staff/brand-family-actions";
import { addBrandRule, removeBrandRule, type BrandMergeResult } from "@/components/staff/brand-merge-actions";
import type { AliasMerge, AliasRuleKind } from "@/lib/ai-search/brand-aliases";
import { cleanBrand } from "@/lib/client/brand-family-path";
import type { BrandMergesRead, BrandRuleRow } from "@/lib/client/brand-merges-read";
import type { ClientKey } from "@/lib/client/active-client";

type Loaded = Extract<BrandMergesRead, { ok: true }>;

const RULE_WORDS: Record<AliasRuleKind, string> = {
  same: "is the same brand as",
  family: "counts under",
  different: "is never merged with",
};

const REASON_WORDS: Record<AliasMerge["reason"], string> = {
  "company words": "same name with a company word",
  "parent brand": "written with another brand",
  acronym: "initials",
  typo: "spelling slip",
  "staff: same brand": "staff rule",
  "staff: family": "staff rule: family",
};

function useRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const run = (act: () => Promise<BrandMergeResult>, done?: () => void) =>
    startTransition(async () => {
      setError(null);
      const result = await act();
      if (!result.ok) return setError(result.message);
      done?.();
      router.refresh();
    });
  return { error, busy, run };
}

function MergeList({ client, merges, busy, run }: { client: ClientKey; merges: AliasMerge[]; busy: boolean; run: ReturnType<typeof useRun>["run"] }) {
  if (merges.length === 0) return <p className="brand-family-meta">No rival names are merged.</p>;
  return (
    <ul className="brand-family-list" data-brand-merge-count={merges.length}>
      {merges.map((m) => (
        <li key={`${m.from}>${m.to}`} className="brand-family-row" data-brand-merge-from={m.from}>
          <span className="brand-family-name">
            {m.from} ({m.fromCount}) → {m.to} ({m.toCount})
          </span>
          <span className="brand-family-meta">{REASON_WORDS[m.reason]}</span>
          {m.reason.startsWith("staff") ? (
            <span />
          ) : (
            <button
              type="button"
              className="brand-family-remove"
              disabled={busy}
              onClick={() => run(() => addBrandRule(client, "different", m.to, m.from, false))}
            >
              <X size={14} aria-hidden />
              <span>Not the same brand</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function RuleList({ rules, busy, run }: { rules: BrandRuleRow[]; busy: boolean; run: ReturnType<typeof useRun>["run"] }) {
  if (rules.length === 0) return <p className="brand-family-meta">No staff rules yet.</p>;
  return (
    <ul className="brand-family-list" data-brand-rule-count={rules.length}>
      {rules.map((r) => (
        <li key={r.id} className="brand-family-row" data-brand-rule={r.rule}>
          <span className="brand-family-name">
            {r.alias} {RULE_WORDS[r.rule]} {r.brand}
          </span>
          <span className="brand-family-meta">
            {r.client_key ? "This client" : "Every client"}
            {r.added_by ? ` · ${r.added_by}` : ""}
          </span>
          <button type="button" className="brand-family-remove" disabled={busy} onClick={() => run(() => removeBrandRule(r.id))}>
            <X size={14} aria-hidden />
            <span>Remove</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function RuleForm({ client, busy, run }: { client: ClientKey; busy: boolean; run: ReturnType<typeof useRun>["run"] }) {
  const [rule, setRule] = useState<AliasRuleKind>("same");
  const [alias, setAlias] = useState("");
  const [brand, setBrand] = useState("");
  const [every, setEvery] = useState(false);
  const ready = !!cleanBrand(alias) && !!cleanBrand(brand);
  return (
    <form
      className="brand-family-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) run(() => addBrandRule(client, rule, brand, alias, every), () => { setAlias(""); setBrand(""); });
      }}
    >
      <label htmlFor="brand-rule-alias">Add a rule</label>
      <input id="brand-rule-alias" className="sites-review-select" value={alias} maxLength={80} placeholder="Name, e.g. LTD"
        onChange={(e) => setAlias(e.target.value)} disabled={busy} />
      <select className="sites-review-select" value={rule} onChange={(e) => setRule(e.target.value as AliasRuleKind)} disabled={busy} aria-label="Rule">
        <option value="same">{RULE_WORDS.same}</option>
        <option value="family">{RULE_WORDS.family}</option>
        <option value="different">{RULE_WORDS.different}</option>
      </select>
      <input className="sites-review-select" value={brand} maxLength={80} placeholder="Brand, e.g. ESP" aria-label="Brand"
        onChange={(e) => setBrand(e.target.value)} disabled={busy} />
      <label className="brand-merge-every">
        <input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} disabled={busy} /> Every client
      </label>
      <button type="submit" className="sites-review-save" disabled={busy || !ready}>
        Add
      </button>
    </form>
  );
}

/** A-12 brand merges: what the dashboard merges for this client's rivals, and the staff rules that adjust it. */
export function BrandMergesSection({ client, brand, read }: { client: ClientKey; brand: string; read: BrandMergesRead }) {
  const { error, busy, run } = useRun();
  if (!read.ok) {
    return (
      <p className="sites-review-error" role="status">
        {read.message}
      </p>
    );
  }
  const loaded: Loaded = read;
  return (
    <section data-brand-merges={client}>
      <h2>Rival name merges</h2>
      <p className="sites-review-lead">
        Rival names that are the same brand count as one: spelling slips (Ibaneb), initials (PRS for Paul Reed Smith), and
        the name written with a company word or another brand (C.F. Martin, Ernie Ball Music Man). Counts are every
        reading so far. Merges never touch {brand}&apos;s own brand family, so no win or loss changes.
      </p>
      <MergeList client={client} merges={loaded.merges} busy={busy} run={run} />
      {loaded.ownNames.length > 0 ? (
        <>
          <h3>Rival names that look like {brand}</h3>
          <ul className="brand-family-list" data-brand-own-names={loaded.ownNames.length}>
            {loaded.ownNames.map((m) => (
              <li key={m.from} className="brand-family-row">
                <span className="brand-family-name">
                  {m.from} ({m.fromCount}) looks like {m.to}
                </span>
                <span className="brand-family-meta">counted as a rival today</span>
                <button type="button" className="brand-family-remove" disabled={busy} onClick={() => run(() => changeBrandFamily(client, m.from, "add"))}>
                  <span>Add to brand family</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h3>Staff rules</h3>
      <RuleList rules={loaded.rules} busy={busy} run={run} />
      <RuleForm client={client} busy={busy} run={run} />
      {error ? (
        <p className="sites-review-row-error" role="status" data-brand-merge-error="">
          {error}
        </p>
      ) : null}
    </section>
  );
}
