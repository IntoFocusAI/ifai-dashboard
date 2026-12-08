import type { HistoryRunSummary } from "@/lib/ai-search/history-eligibility";
import { runDay, windowRunExclusion } from "@/lib/ai-search/default-window";
import type { AiSearchRead } from "@/lib/ai-search/types";
import type { ClientKey } from "@/lib/client/active-client";
import { actuationFromLive, foundationInputsFromLive } from "@/lib/fender-canvas/consensus-scores-from-live";
import {
  consensusScore,
  requiredMarketplaceSpecShare,
  type CommerceInputs,
  type FoundationInputs,
  type ShareInput,
} from "@/lib/fender-canvas/consensus-scores";
import type { ClientBasis } from "@/lib/fender-canvas/actuation-records";
import { buildSpecPages, type SpecPageSourceRow } from "@/lib/fender-canvas/machine-readability";
import { amazonSpecGapsFinding, type AmazonSpecRow } from "@/lib/fender-canvas/portfolio-retail";
import { pillarRecord, type ScoreSnapshot } from "@/lib/fender-canvas/score-snapshot";

/**
 * SC-05: re-save a week whose weekly save read only part of its inputs (23 Nov, 30 Nov and 7 Dec
 * 2026, after the 23 Nov login lockdown). Nothing is read as of today:
 *  - an input the original save did read is kept exactly as stored (findability, retail);
 *  - spec pages and Amazon specs are rebuilt from the stored spec checks (checked_at) of the
 *    listings in the catalog at that moment (catalog change history), as the spec view showed them;
 *  - the AI inputs and Actuation's E1 come from the published runs of the 30 days ending on the run
 *    that was published at that moment (runs keep their publish date);
 *  - Actuation's P1, P2, E2 and E3 come from the Actuation records, which keep their dates. The basis
 *    read only reports today's state, so a week is rebuilt only while no record exists (true on
 *    8 Dec 2026); otherwise Actuation is left out of that week rather than read as of today.
 * Scores come from consensusScore, the function consensusFromLive and the cards use.
 */

export type StoredSnapshotRow = {
  client_key: string;
  week_start: string;
  saved_at: string;
  inputs: {
    reads?: Record<string, string>;
    foundationInputs?: FoundationInputs;
    commerceInputs?: CommerceInputs | null;
    [key: string]: unknown;
  } | null;
};

/** Spec history tables per client: the stored checks, and the catalog's change log for membership. */
const SPEC_HISTORY: Partial<Record<ClientKey, { checks: string; catalogHistory: string }>> = {
  fender: { checks: "command.fmic_spec_readiness", catalogHistory: "command.fmic_electric_catalog_history" },
};

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}(:?\d{2})?)$/;

/**
 * The spec rows public.canvas_spec_readiness showed at `at`: each listing's newest check made by
 * then, for listings that had a Buy Box seller in the catalog then. Checked against the 16 Nov save
 * (1,083 Amazon-checked listings, 195 brand pages): same counts. One JSON array, read with psql.
 */
export function specRowsAsOfSql(client: ClientKey, at: string): string {
  const tables = SPEC_HISTORY[client];
  if (!tables) throw new Error(`No spec history source for ${client}.`);
  if (!ISO_INSTANT.test(at)) throw new Error(`Bad time: ${at}`);
  return `with catalog as (
  select h.asin from (
    select distinct on (entity_key) row_data->>'asin' as asin, row_data->>'buybox_seller' as seller, op
    from ${tables.catalogHistory}
    where updated_at <= timestamptz '${at}'
    order by entity_key, updated_at desc
  ) h where h.seller is not null and h.op <> 'DELETE'
),
latest as (
  select distinct on (s.asin) s.asin, s.title, s.amazon_checked, s.amazon_missing_fields, s.checked_at,
    s.fender_url, s.fender_found, s.fender_missing_fields
  from ${tables.checks} s
  where s.checked_at <= timestamptz '${at}' and s.asin in (select asin from catalog)
  order by s.asin, s.checked_at desc nulls last
)
select coalesce(json_agg(latest order by asin), '[]'::json) from latest;`;
}

/** The day the default AI window ended at `at`: the newest run published by then that counts. */
export function windowEndAt(runs: readonly HistoryRunSummary[], at: string): string | null {
  const cutoff = Date.parse(at);
  let best: { time: number; day: string } | null = null;
  for (const run of runs) {
    if (windowRunExclusion(run) != null || !run.published_at) continue;
    const time = Date.parse(run.published_at);
    if (!(time <= cutoff)) continue;
    const day = runDay(run);
    if (day && (!best || time > best.time)) best = { time, day };
  }
  return best?.day ?? null;
}

/** True when the basis holds no program in place and no item: then it is the same on every day. */
export function basisIsEmpty(basis: ClientBasis): boolean {
  return basis.programs.length === 0 && Object.values(basis.items).every((n) => !n);
}

export type RebuildReads = {
  /** Spec rows as of the original save (specRowsAsOfSql), or null when not read. */
  specRows: (SpecPageSourceRow & AmazonSpecRow)[] | null;
  /** The AI read for the window that ended at the original save. */
  ai: AiSearchRead;
  aiWindow: { pillLabel: string; runCount: number; enginesReady: boolean; newestRunAt: string | null } | null;
  /** Today's Actuation basis; used only when basisIsEmpty. */
  actuation: ClientBasis | null;
};

export type RebuildResult =
  | { ok: true; snapshot: ScoreSnapshot; rebuilt: string[]; kept: string[]; checks: string[] }
  | { ok: false; reason: string };

function sameShare(a: ShareInput | null | undefined, b: ShareInput | null | undefined): boolean {
  return (a?.numerator ?? null) === (b?.numerator ?? null) && (a?.denominator ?? null) === (b?.denominator ?? null);
}

function shareText(value: ShareInput | null | undefined): string {
  return value ? `${value.numerator}/${value.denominator}` : "none";
}

function rounded(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

/**
 * One week rebuilt from its stored row plus the as-of reads. Refuses (ok: false) when an input the
 * original save missed cannot be read as of that week.
 */
export function rebuildSnapshot(args: {
  client: { key: ClientKey; setAsideKey: string };
  stored: StoredSnapshotRow;
  reads: RebuildReads;
  commit: string | null;
}): RebuildResult {
  const { client, stored, reads } = args;
  const original = stored.inputs ?? {};
  const was = original.reads ?? {};
  const kept: string[] = [];
  const rebuilt: string[] = [];
  const checks: string[] = [];
  const asOf = stored.saved_at.slice(0, 10);

  if (was.findability !== "ready") return { ok: false, reason: "findability was not read that week and has no stored history" };
  if (was.retail !== "ready" || !original.commerceInputs) {
    return { ok: false, reason: "the retail read was not read that week and has no stored history" };
  }
  kept.push("findability", "retail");
  const storedFoundation = original.foundationInputs;
  if (!storedFoundation) return { ok: false, reason: "the stored row has no Foundation inputs" };
  if (reads.ai.phase !== "ready") return { ok: false, reason: "the AI runs for that window did not load" };

  // AI and spec inputs, as of the original save.
  const specPages = reads.specRows ? buildSpecPages(reads.specRows) : null;
  const specGaps = reads.specRows
    ? amazonSpecGapsFinding(reads.specRows, { now: Date.parse(stored.saved_at) }).detail
    : null;
  const asOfFoundation = foundationInputsFromLive({
    findability: { phase: "error", message: "kept from the stored row" },
    specPages,
    retail: { phase: "error" },
    ai: reads.ai,
  });
  const requiredMarketplaceSpecs = specGaps ? requiredMarketplaceSpecShare(specGaps.gaps, specGaps.checked) : null;

  const foundation: FoundationInputs = { ...storedFoundation };
  const fill = (key: keyof FoundationInputs, value: ShareInput | null, source: string) => {
    if (storedFoundation[key] != null) {
      kept.push(key);
      if (value != null) checks.push(`${key}: stored ${shareText(storedFoundation[key])}, as-of read ${shareText(value)}${sameShare(storedFoundation[key], value) ? " (same)" : " (DIFFERENT)"}`);
      return true;
    }
    if (value == null) return false;
    foundation[key] = value;
    rebuilt.push(`${key} (${source})`);
    return true;
  };
  if (!fill("machineReadableSpecs", asOfFoundation.machineReadableSpecs, "spec checks as of the save")) {
    return { ok: false, reason: "spec pages were not read that week and the spec history was not read" };
  }
  if (!fill("requiredMarketplaceSpecs", requiredMarketplaceSpecs, "spec checks as of the save")) {
    return { ok: false, reason: "Amazon specs were not read that week and the spec history was not read" };
  }
  if (!fill("unbrandedNamedMost", asOfFoundation.unbrandedNamedMost, "AI runs published by the save")) {
    return { ok: false, reason: "the AI window has no unbranded answers" };
  }
  if (!fill("factCheckMatch", asOfFoundation.factCheckMatch, "AI runs published by the save")) {
    return { ok: false, reason: "the AI window has no fact-checked answers" };
  }

  // Actuation: E1 from the as-of AI read; the other factors only while no record exists.
  let actuation = null;
  if (reads.actuation && basisIsEmpty(reads.actuation)) {
    actuation = actuationFromLive({ ai: reads.ai, actuation: reads.actuation, asOf });
    rebuilt.push("actuation (E1 from AI runs published by the save; no Actuation records exist)");
  } else {
    checks.push("actuation left out: Actuation records exist now, so the basis cannot be read as of that week");
  }

  const commerce = original.commerceInputs;
  const consensus = consensusScore(foundation, commerce, { authorizedPartners: null, actuation });
  const pillar = (p: typeof consensus.foundation) => (p.included ? rounded(p.score) : null);
  return {
    ok: true,
    rebuilt,
    kept,
    checks,
    snapshot: {
      clientKey: client.setAsideKey,
      weekStart: stored.week_start,
      consensus: rounded(consensus.score),
      foundation: pillar(consensus.foundation),
      commerce: pillar(consensus.commerce),
      actuation: pillar(consensus.actuation),
      inputs: {
        ...original,
        foundationInputs: foundation,
        actuationFactors: consensus.actuation.actuation?.factors ?? null,
        coverage: consensus.coverage,
        pillars: {
          foundation: pillarRecord(consensus.foundation),
          commerce: pillarRecord(consensus.commerce),
          actuation: pillarRecord(consensus.actuation),
        },
        aiWindow: reads.aiWindow,
        commit: args.commit,
        rebuild: {
          decision: "SC-05 (decisions 221-223)",
          asOf: stored.saved_at,
          kept,
          rebuilt,
          original: {
            saved_at: stored.saved_at,
            reads: original.reads ?? null,
            foundationInputs: storedFoundation,
            aiWindow: original.aiWindow ?? null,
            commit: original.commit ?? null,
          },
        },
      },
    },
  };
}
