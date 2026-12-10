// Slices of the AI Search lines (8 and 9), approved by Brian Magazu on 30 Nov 2026 from PR 285
// (docs/estimate-proposals-2026-11-23.md, items 2 and 5). Both are ranges only, on the brand's
// all-channel sales (the revenue figure in the client's settings: a public placeholder with an
// asterisk until the client gives its own). Neither is ever added to Phase 1 or to each other: they
// are shares of lines 8 and 9, which create no new money (overlap rule 6).
//
//   Exact official brand-site pages (item 2):
//     all-channel sales x (line 8 + line 9 as shares of sales) x the share of AI sources planned for
//     the brand's own pages (15%) x the sales-weighted share of checked listings with no exact page
//     x the share captured in the first year (25% / 50% / 100%).
//     A listing whose only brand-site match is a product-line ("family") page counts as half
//     covered: its sales count at 50% in the missing share (Brian Magazu, 30 Nov 2026).
//
//   Outreach to buying-guide sites (item 5): the approved AI Actuation line (line 11) split by
//   publication.
//     all-channel sales x (line 8 + line 9 as shares of sales) x 85% (what is left after the brand's
//     own pages take 15%) x the publication's share of the sources in the Unbranded Discovery
//     answers a rival led, in the date-pill window, with the dashboard's stored question roles.
//     A source is one site cited in one answer.
//
// Nothing here names a client.

import { citationEvidence } from "@/lib/ai-search/citations";
import { questionRole } from "@/lib/ai-search/question-role";
import { memoByRead } from "@/lib/ai-search/read-memo";
import { callOutcome } from "@/lib/ai-search/run-metrics";
import type { AiSearchRead, AiSearchSnapshot } from "@/lib/ai-search/types";
import { findabilityOutcome, type FindabilityRow } from "@/lib/findability/outcomes";
import { aiEstimatesFor } from "./ai-gap-read";
import { AI_BRANDED_SHARE, AI_RECOMMENDATION_CONVERSION, AI_UNBRANDED_SHARE, BRAND_PAGES_SOURCE_SHARE, BRAND_SITE_FIRST_YEAR_CAPTURE, EARNED_MEDIA_CONTEXT_SOURCES, FAMILY_PAGE_CREDIT } from "./benchmarks";
import { ENTERPRISE_PLACEHOLDER_LABEL, type BrandRevenueInput } from "./enterprise";
import { add, benchmarkInput, uniqueSources, ZERO } from "./line";
import type { ClientEstimates } from "./live-inputs";
import { emptySalesSplit, resolveListingSales } from "./sales-coverage";
import type { BenchmarkSource, EstimateRange, EstimateResult, EstimateTrailInput } from "./types";

/** One publication's sources in the rival-led Unbranded Discovery answers. */
export type PublicationSources = { domain: string; sources: number };

/** The sources in the Unbranded Discovery answers a rival led: one per site per answer. */
export type RivalLedSources = { total: number; answers: number; publications: PublicationSources[]; asOf: string | null };

/** Per snapshot: the rival-led Unbranded Discovery answers' sources, publications largest first. */
export const rivalLedSources: (snapshot: AiSearchSnapshot) => RivalLedSources = memoByRead((snapshot: AiSearchSnapshot): RivalLedSources => {
  const rivalLed = snapshot.calls.filter((call) => questionRole(call) === "unbranded_discovery" && callOutcome(call) === "competitor_win");
  const rows = citationEvidence(rivalLed, snapshot.citations, "commercial").rows;
  const seen = new Set<string>();
  const answers = new Set<string>();
  const byDomain = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    const key = `${row.simulationId}|${row.domain}`;
    if (seen.has(key)) continue;
    seen.add(key);
    answers.add(row.simulationId);
    total += 1;
    if (row.sourceClass === "editorial") byDomain.set(row.domain, (byDomain.get(row.domain) ?? 0) + 1);
  }
  const publications = [...byDomain.entries()]
    .map(([domain, sources]) => ({ domain, sources }))
    .sort((a, b) => b.sources - a.sources || a.domain.localeCompare(b.domain));
  return { total, answers: answers.size, publications, asOf: (snapshot.run.completed_at ?? snapshot.run.published_at ?? "").slice(0, 10) || null };
});

/**
 * The sales-weighted share of checked listings with no exact official page. A listing whose only
 * match is a product-line (family) page counts as half covered (FAMILY_PAGE_CREDIT).
 */
export type MissingPagesShare = {
  checked: number;
  /** Checked listings with no exact page, family-page listings included. */
  missing: number;
  /** Of those, listings whose only match is a family page. */
  family: number;
  /** Checked listings with annual sales above $0, and their sales. */
  withSales: number;
  sales: number;
  /** Sales of listings with no exact page, a family-page listing's at half. */
  missingSales: number;
  /** missingSales / sales, 0 to 1; null when no checked listing has sales. */
  share: number | null;
};

export function missingPagesShare(rows: readonly FindabilityRow[], est: Pick<ClientEstimates, "inputs" | "ctx">): MissingPagesShare {
  const byAsin = new Map(est.inputs.map((listing) => [listing.asin, listing]));
  const out: MissingPagesShare = { checked: 0, missing: 0, family: 0, withSales: 0, sales: 0, missingSales: 0, share: null };
  for (const row of rows) {
    const outcome = findabilityOutcome(row);
    if (outcome === "not_checked") continue;
    out.checked += 1;
    if (outcome !== "exact_official_product") out.missing += 1;
    if (outcome === "official_family_page") out.family += 1;
    // How much of the listing's sales lacks an exact page: all of it, or half for a family page.
    const gap = outcome === "exact_official_product" ? 0 : outcome === "official_family_page" ? 1 - FAMILY_PAGE_CREDIT.mid : 1;
    const listing = byAsin.get(row.asin);
    const annual = listing ? (resolveListingSales(listing, est.ctx).annual?.range.mid ?? 0) : 0;
    if (!(annual > 0)) continue;
    out.withSales += 1;
    out.sales += annual;
    out.missingSales += annual * gap;
  }
  out.share = out.sales > 0 ? out.missingSales / out.sales : null;
  return out;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
const pct2 = (x: number) => `${Math.round(x * 10000) / 100}%`;
const scaleRange = (r: EstimateRange, k: number): EstimateRange => ({ low: Math.round(r.low * k), mid: Math.round(r.mid * k), high: Math.round(r.high * k) });

export const AI_SLICE_PLACEHOLDER_TIP =
  "On the brand's sales in every channel: the public revenue figure in the client's settings, a placeholder until the client gives its own.";

function revenueSource(revenue: BrandRevenueInput): BenchmarkSource {
  const placeholder = revenue.basis === "public_placeholder";
  return {
    id: "brand_revenue",
    title: revenue.source_title,
    url: revenue.source_url,
    date: revenue.source_date,
    usedFor: placeholder ? ENTERPRISE_PLACEHOLDER_LABEL : "The brand's annual sales, given at onboarding",
    credibility: placeholder ? `Low for this use: ${revenue.scope}.` : revenue.scope,
    verified: false,
  };
}

/** Shared base: all-channel sales x (line 8 + line 9 as shares of sales). null without either. */
function aiBase(revenue: BrandRevenueInput | null | undefined, rates: { unbranded: EstimateRange | null; branded: EstimateRange | null } | null): EstimateRange | null {
  if (!revenue || !(revenue.annual_sales_usd > 0) || !rates || (!rates.unbranded && !rates.branded)) return null;
  const rate = add(rates.unbranded ?? ZERO, rates.branded ?? ZERO);
  return { low: rate.low * revenue.annual_sales_usd, mid: rate.mid * revenue.annual_sales_usd, high: rate.high * revenue.annual_sales_usd };
}

function sliceResult(
  spec: Pick<EstimateResult["trail"], "lineId" | "title" | "means" | "formula" | "confidenceReason" | "mostImprovedBy" | "notes"> & { inputs: EstimateTrailInput[] },
  range: EstimateRange | null,
  revenue: BrandRevenueInput | null | undefined,
  benchmarks: EstimateResult["trail"]["benchmarks"],
  coverage: EstimateResult["trail"]["coverage"],
  context: BenchmarkSource[] = [],
): EstimateResult {
  return {
    lineId: spec.lineId,
    status: range ? "estimated" : "not_available",
    range,
    label: "analyst estimate",
    asterisk: Boolean(range) && revenue?.basis === "public_placeholder",
    countsInTotal: false,
    rangeOnly: true,
    trail: {
      lineId: spec.lineId,
      title: spec.title,
      means: spec.means,
      formula: spec.formula,
      inputs: spec.inputs,
      coverage,
      salesSources: emptySalesSplit(),
      benchmarks,
      sources: uniqueSources(benchmarks, [...(revenue ? [revenueSource(revenue)] : []), ...context]),
      confidence: "low",
      confidenceReason: spec.confidenceReason,
      mostImprovedBy: spec.mostImprovedBy,
      notes: spec.notes,
      listings: [],
    },
  };
}

const AI_BENCHMARKS = [AI_UNBRANDED_SHARE, AI_BRANDED_SHARE, AI_RECOMMENDATION_CONVERSION];

function baseInputs(revenue: BrandRevenueInput | null | undefined, rates: { unbranded: EstimateRange | null; branded: EstimateRange | null } | null, asOf: string | null): EstimateTrailInput[] {
  const rate = rates ? add(rates.unbranded ?? ZERO, rates.branded ?? ZERO) : null;
  const placeholder = revenue?.basis === "public_placeholder";
  return [
    { key: "brand_revenue", label: placeholder ? ENTERPRISE_PLACEHOLDER_LABEL : "The brand's annual sales", value: revenue?.annual_sales_usd ?? null, unit: "usd", kind: placeholder ? "benchmark" : "client", source: "brand_revenue", asOf: revenue?.source_date ?? null },
    {
      key: "ai_rate",
      label: "AI Search gaps as a share of brand sales (Unbranded Discovery plus Branded Consideration)",
      value: rate ? `${pct2(rate.low)} low, ${pct2(rate.mid)} mid, ${pct2(rate.high)} high` : null,
      unit: "text",
      kind: "derived",
      source: "ai_unbranded + ai_branded",
      asOf,
    },
  ];
}

/** Item 2: exact official brand-site pages, a range on all-channel sales. */
export function estimateExactPages(
  revenue: BrandRevenueInput | null | undefined,
  rates: { unbranded: EstimateRange | null; branded: EstimateRange | null } | null,
  pages: MissingPagesShare | null,
  asOf: string | null = null,
): EstimateResult {
  const base = aiBase(revenue, rates);
  const share = pages?.share ?? null;
  const k = BRAND_PAGES_SOURCE_SHARE;
  const c = BRAND_SITE_FIRST_YEAR_CAPTURE;
  const range: EstimateRange | null =
    base && share != null
      ? {
          low: Math.round(base.low * k.low * share * c.low),
          mid: Math.round(base.mid * k.mid * share * c.mid),
          high: Math.round(base.high * k.high * share * c.high),
        }
      : null;
  const fmt = (x: number) => new Intl.NumberFormat("en-US").format(x);
  return sliceResult(
    {
      lineId: "brand_site_pages",
      title: "Publish exact official brand-site pages",
      means: "Added sales in a year, in every channel, if every checked product had its own exact page on the brand's site for AI assistants to read and cite. A share of the AI Search gaps, never added to Phase 1.",
      formula:
        "Brand sales in every channel x the AI Search gaps as a share of sales x the share of AI sources planned for the brand's own pages x the sales-weighted share of checked listings with no exact page x the share captured in the first year. A product-line page counts as half a page, so a listing whose only match is a product-line page adds half its sales to the share. The low figure uses the lows and the high figure the highs.",
      inputs: [
        ...baseInputs(revenue, rates, asOf),
        benchmarkInput(k),
        {
          key: "listings_no_exact_page",
          label: "Checked listings with no exact official page",
          value: pages ? `${fmt(pages.missing)} of ${fmt(pages.checked)}, ${fmt(pages.family)} of them with a product-line page` : null,
          unit: "text",
          kind: "collected",
          source: "canvas_spec_findability.latest_state",
          asOf,
        },
        benchmarkInput(FAMILY_PAGE_CREDIT),
        { key: "sales_weighted_share", label: "The same, weighted by Amazon sales (a product-line page counts as half a page)", value: share != null ? pct(share) : null, unit: "text", kind: "derived", source: "canvas_spec_findability x Amazon sales, measured plus estimated", asOf },
        benchmarkInput(c),
      ],
      confidenceReason:
        "The AI rates and the missing pages are measured. The share of AI sources the brand's pages can win and the share of shopping an AI answer shapes are assumptions, and the brand's sales are a stand-in until the client gives its own.",
      mostImprovedBy: "The brand's sales in every channel (onboarding question 1), and which products belong on its site (question 6).",
      notes: [
        "A slice of the AI Search gaps (Unbranded Discovery plus Branded Consideration). It is never added to Phase 1 or to the outreach figure.",
        "A product-line page counts as half a page: the listing is half covered.",
        "Brand-site sales of products shoppers cannot find there stay Not available* until onboarding gives brand-site sales.",
      ],
    },
    range,
    revenue,
    [...AI_BENCHMARKS, k, FAMILY_PAGE_CREDIT, c],
    { total: pages?.checked ?? 0, measured: pages?.withSales ?? 0, estimated: 0, notAvailable: 0, reportedNoSales: 0, partial: false, tooltip: null, sentence: pages ? `${fmt(pages.withSales)} of ${fmt(pages.checked)} checked listings carry Amazon sales and set the weighting` : "" },
  );
}

/** Item 5: one publication's slice, or every publication together (domain null). */
function outreachSlice(
  revenue: BrandRevenueInput | null | undefined,
  rates: { unbranded: EstimateRange | null; branded: EstimateRange | null } | null,
  sources: RivalLedSources,
  domain: string | null,
  asOf: string | null,
): EstimateResult {
  const base = aiBase(revenue, rates);
  const count = domain ? (sources.publications.find((p) => p.domain === domain)?.sources ?? 0) : sources.publications.reduce((s, p) => s + p.sources, 0);
  const share = sources.total > 0 ? count / sources.total : null;
  const keep = 1 - BRAND_PAGES_SOURCE_SHARE.mid;
  const range = base && share != null ? scaleRange(base, keep * share) : null;
  const fmt = (x: number) => new Intl.NumberFormat("en-US").format(x);
  const who = domain ?? "buying-guide and editorial sites";
  const top = sources.publications.slice(0, 5).map((p) => `${p.domain} ${fmt(p.sources)}`).join(", ");
  return sliceResult(
    {
      lineId: "ai_actuation",
      title: domain ? `Outreach to ${domain}` : "Outreach to buying-guide sites",
      means: `The part of the AI Search gaps that sits in answers citing ${who}, which outreach could close. A share of the AI Search gaps, never added to Phase 1.`,
      formula:
        "Brand sales in every channel x the AI Search gaps as a share of sales x 85% (what is left after the brand's own pages take 15%) x the publication's share of the sources in the Unbranded Discovery answers a rival led. The low figure uses the lows and the high figure the highs.",
      inputs: [
        ...baseInputs(revenue, rates, asOf),
        { key: "after_own_pages", label: "Share left after the brand's own pages", value: pct(keep), unit: "text", kind: "assumption", source: BRAND_PAGES_SOURCE_SHARE.id, asOf: null },
        { key: "rival_led_sources", label: "Sources in the Unbranded Discovery answers a rival led (one per site per answer)", value: `${fmt(sources.total)} in ${fmt(sources.answers)} answers`, unit: "text", kind: "collected", source: "canvas_ai_citations, rival-led Unbranded Discovery answers in the date-pill window", asOf: sources.asOf },
        { key: "publication_sources", label: domain ? `Sources from ${domain}` : "Sources from buying-guide and editorial sites", value: share != null ? `${fmt(count)} of ${fmt(sources.total)} (${pct(share)})` : null, unit: "text", kind: "collected", source: "canvas_ai_citations, sites classed as publications", asOf: sources.asOf },
        ...(domain ? [] : [{ key: "top_publications", label: "Largest publications", value: top || null, unit: "text" as const, kind: "collected" as const, source: "canvas_ai_citations", asOf: sources.asOf }]),
      ],
      confidenceReason:
        "The citation counts are measured. A site's share of citations is taken as its share of influence, and the share of shopping an AI answer shapes is the widest range in the estimates. The brand's sales are a stand-in until the client gives its own.",
      mostImprovedBy: "Dated placements, so the brand's rate in answers citing a publication can be compared before and after.",
      notes: [
        "The approved AI Actuation figure split by publication. It is never added to Phase 1 or to the exact-pages figure.",
        "The size of the prize in those answers, not a forecast of what one campaign wins.",
        "Retailer sites stay with the listing fixes.",
      ],
    },
    range,
    revenue,
    [...AI_BENCHMARKS, BRAND_PAGES_SOURCE_SHARE],
    { total: 0, measured: 0, estimated: 0, notAvailable: 0, reportedNoSales: 0, partial: false, tooltip: null, sentence: "" },
    EARNED_MEDIA_CONTEXT_SOURCES,
  );
}

export type AiSliceEstimates = {
  exactPages: EstimateResult;
  /** Every publication together. */
  outreach: EstimateResult;
  /** By publication domain, largest first. */
  byPublication: Map<string, EstimateResult>;
};

/** Items 2 and 5 from the estimates, the date-pill window's AI read and the official-page read. Null until the AI read is ready. */
export function estimateAiSlices(est: ClientEstimates, ai: AiSearchRead, findability: readonly FindabilityRow[] | null): AiSliceEstimates | null {
  if (ai.phase !== "ready") return null;
  const lines = aiEstimatesFor(est, ai);
  const rates = lines.phase === "ready" ? lines.rates : null;
  const sources = rivalLedSources(ai.snapshot);
  const pages = findability ? missingPagesShare(findability, est) : null;
  const byPublication = new Map<string, EstimateResult>();
  for (const p of sources.publications) byPublication.set(p.domain, outreachSlice(est.revenue, rates, sources, p.domain, sources.asOf));
  return {
    exactPages: estimateExactPages(est.revenue, rates, pages, est.dataAsOf),
    outreach: outreachSlice(est.revenue, rates, sources, null, sources.asOf),
    byPublication,
  };
}

/** A slice's monthly mid, for the central ranking's rule 2. */
export function sliceMonthly(result: EstimateResult | null | undefined): number | null {
  return result?.status === "estimated" && result.range ? result.range.mid / 12 : null;
}
