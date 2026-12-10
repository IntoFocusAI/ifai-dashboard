"use client";

import "@/lib/canvas-sdk/canvas-sdk.css";
import "@/components/staff/sites-to-review.css";
import "@/components/staff/brand-family.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft, X } from "lucide-react";
import { ThemedMain } from "@/components/theme/ThemedMain";
import { changeBrandFamily } from "@/components/staff/brand-family-actions";
import { BrandMergesSection } from "@/components/staff/BrandMergesSection";
import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { BRAND_FAMILY_PATH, cleanBrand } from "@/lib/client/brand-family-path";
import type { BrandFamilyRead } from "@/lib/client/brand-family-read";
import type { BrandMergesRead } from "@/lib/client/brand-merges-read";
import { clientHref, clientProfile, listClientKeys, type ClientKey } from "@/lib/client/active-client";

/** Every client the viewer may open, as full page loads so the list is read again for the brand picked. */
function ClientSwitch({ client }: { client: ClientKey }) {
  return (
    <div className="segmented-control" role="group" aria-label="Client">
      {listClientKeys().map((key) => (
        <a
          key={key}
          href={clientHref(key, BRAND_FAMILY_PATH)}
          className={`segmented-btn${key === client ? " active" : ""}`}
          aria-current={key === client ? "page" : undefined}
          data-brand-family-client={key}
        >
          {clientProfile(key).brandName}
        </a>
      ))}
    </div>
  );
}

function addedLine(addedBy: string | null, addedAt: string): string {
  const day = new Date(addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return addedBy ? `Added ${day} by ${addedBy}` : `Added ${day}`;
}

function FamilyEditor({ client, rows }: { client: ClientKey; rows: Extract<BrandFamilyRead, { ok: true }>["rows"] }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const run = (brand: string, action: "add" | "remove") =>
    startTransition(async () => {
      setError(null);
      const result = await changeBrandFamily(client, brand, action);
      if (!result.ok) return setError(result.message);
      if (action === "add") setDraft("");
      router.refresh();
    });

  return (
    <>
      <ul className="brand-family-list" data-brand-family-count={rows.length}>
        {rows.map((row) => (
          <li key={row.brand_key} className="brand-family-row" data-brand-family-brand={row.brand}>
            <span className="brand-family-name">{row.brand}</span>
            <span className="brand-family-meta">{addedLine(row.added_by, row.added_at)}</span>
            <button
              type="button"
              className="brand-family-remove"
              aria-label={`Remove ${row.brand}`}
              disabled={busy || rows.length <= 1}
              onClick={() => run(row.brand, "remove")}
            >
              <X size={14} aria-hidden />
              <span>Remove</span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="brand-family-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (cleanBrand(draft)) run(draft, "add");
        }}
      >
        <label htmlFor="brand-family-input">Add a brand name</label>
        <input
          id="brand-family-input"
          className="sites-review-select"
          value={draft}
          maxLength={80}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="For example, a sister brand the client owns"
          disabled={busy}
        />
        <button type="submit" className="sites-review-save" disabled={busy || !cleanBrand(draft)}>
          Add
        </button>
      </form>
      {error ? (
        <p className="sites-review-row-error" role="status" data-brand-family-error="">
          {error}
        </p>
      ) : null}
    </>
  );
}

export function BrandFamilyView({ client, read, merges }: { client: ClientKey; read: BrandFamilyRead; merges: BrandMergesRead }) {
  const brand = clientProfile(client).brandName;
  return (
    <ThemedMain className="ifai-canvas sites-review-page" data-brand-family={client}>
      <div className="sites-review-card">
        <header className="sites-review-header">
          <div>
            <p className="sites-review-eyebrow">IntoFocus staff</p>
            <h1>Brand family</h1>
          </div>
          <div className="sites-review-actions">
            <ClientSwitch client={client} />
            <Link href={clientHref(client, DASHBOARD_PATH)} className="sites-review-back">
              <ArrowLeft size={14} aria-hidden />
              <span>Back to dashboard</span>
            </Link>
          </div>
        </header>
        <p className="sites-review-lead">
          When an AI answer recommends one of these brands, it counts as a win for {brand}. Add sister brands {brand} owns;
          spellings that differ only in case, spaces or punctuation already match.
        </p>
        {read.ok ? (
          <FamilyEditor key={client} client={client} rows={read.rows} />
        ) : (
          <p className="sites-review-error" role="status">
            {read.message}
          </p>
        )}
      </div>
      <div className="sites-review-card">
        <BrandMergesSection key={client} client={client} brand={brand} read={merges} />
      </div>
    </ThemedMain>
  );
}
