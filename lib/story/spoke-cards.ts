/**
 * ST-01 focal cards for AI Readiness, AI Search Visibility and Competitive Radar (Brian Magazu,
 * 10 Dec 2026: option A for all three; Worker 38.33's mockup). Each story builds two candidate
 * cards: A is shown; B stays in code so a later rule can pick the card with the most news. A
 * confirmed change alert takes over through pickCard (change alerts part 2 plugs in there).
 *
 * Every figure is one the dashboard already shows, from the same functions: the required-field
 * summary the Amazon Specs hero reads (bundle.requiredFields, requiredMissingFieldRows), the
 * citation read Citation Ecosystem reads (citationEvidence), and the rival tallies Competitor Wins
 * reads (competitorTallies). Pure: no reads, no client names (X-35). New wording here is draft;
 * Brian Magazu owns it.
 */

import { citationEvidence } from "@/lib/ai-search/citations";
import { competitorTallies } from "@/lib/ai-search/competitors";
import { periodCategoryLeads } from "@/lib/ai-search/category-standing";
import { roleTally } from "@/lib/ai-search/question-role";
import { AI_TABS, RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import { engineLabel } from "@/lib/ai-search/run-metrics";
import type { AiSearchRead } from "@/lib/ai-search/types";
import { DATA_STATUS_WORD, dataStatusFromNode } from "@/lib/canvas-sdk/data-status";
import { amazonSpecTone } from "@/lib/fender-canvas/amazon-spec-bands";
import { amazonFieldLabel } from "@/lib/fender-canvas/spec-missing-fields";
import { requiredMissingFieldRows } from "@/lib/findability/product-type-required-fields";
import { requiredFieldPct, requiredFieldsPartial, type RequiredFieldSummary } from "@/lib/findability/required-field-coverage";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";
import { shareText } from "@/lib/story/cards";
import { aiState, NOT_AVAILABLE, nOfM } from "@/lib/story/evidence";
import type { ConfirmedChange, StoryCard, StoryCardCandidate, StoryRank } from "@/lib/story/types";

/** The story's card: a confirmed change alert's card, else option A (a later rule may pick the newsiest). */
export function pickCard(candidates: readonly StoryCardCandidate[], change: ConfirmedChange | null = null): StoryCard | null {
  if (change?.confirmed) return change.card;
  return candidates.find((c) => c.id === "a")?.card ?? candidates[0]?.card ?? null;
}

const pct = (n: number, d: number) => (d > 0 ? (n * 100) / d : 0);

/** Ranks sized to the leader: the leader's bar is full. */
function ranked(rows: Array<{ label: string; n: number; text: string; tip: string }>): StoryRank[] {
  const max = Math.max(1, ...rows.map((row) => row.n));
  return rows.map((row, i) => ({ rank: i + 1, label: row.label, value: row.n / max, text: row.text, own: false, tip: row.tip }));
}

/** The figure a card shows while its read loads or after it fails. */
function emptyCard(base: Omit<StoryCard, "status" | "big" | "share" | "countLead" | "count" | "countUnit" | "tip" | "ranks">, big: string): StoryCard {
  return { ...base, status: null, big, share: null, countLead: "", count: "", countUnit: "", tip: null, ranks: [] };
}

/* ---------- AI Readiness: Amazon spec fields ---------- */

/** "guitars", or "guitars and amps": the judged listings' Amazon product types. */
function judgedTypes(summary: RequiredFieldSummary): string {
  const labels = [...new Set([...summary.byAsin.values()].flatMap((j) => (j.kind === "judged" ? [j.list.label] : [])))].sort();
  if (labels.length === 0) return "judged";
  if (labels.length <= 2) return labels.join(" and ");
  return "judged";
}

function missingRanks(summary: RequiredFieldSummary): StoryRank[] {
  return ranked(
    requiredMissingFieldRows(summary)
      .slice(0, 3)
      .map((row) => ({
        label: amazonFieldLabel(row.field),
        n: row.sku_count ?? 0,
        text: shareText(pct(row.sku_count ?? 0, summary.judged)),
        tip: `Missing on ${nOfM(row.sku_count ?? 0, summary.judged)} judged listings.`,
      })),
  );
}

/** How many judged listings miss 6 or more, 3 to 5, 1 or 2, and no required field (option B's bars). */
export function missingGroups(summary: RequiredFieldSummary): Array<{ label: string; count: number }> {
  const groups = [
    { label: "6+", has: (n: number) => n >= 6, count: 0 },
    { label: "3-5", has: (n: number) => n >= 3 && n <= 5, count: 0 },
    { label: "1-2", has: (n: number) => n >= 1 && n <= 2, count: 0 },
    { label: "0", has: (n: number) => n === 0, count: 0 },
  ];
  for (const j of summary.byAsin.values()) {
    if (j.kind !== "judged") continue;
    const group = groups.find((g) => g.has(j.missing.length));
    if (group) group.count += 1;
  }
  return groups.map(({ label, count }) => ({ label, count }));
}

/**
 * AI Readiness. A: required fields filled, the Amazon Specs hero's N of M and status word, with
 * the fields missing most (no history is stored, so a meter, not a trend). B: listings with every
 * required field (the analysis line's figure), with listings grouped by fields missing.
 */
export function readinessCandidates(req: RequiredFieldSummary | null | "loading"): StoryCardCandidate[] {
  const open = { spokeId: "specs", subTab: "Amazon Specs" };
  const a = { key: "specs-fields-filled" as const, kind: "fields-filled" as const, title: "Amazon spec fields", subtitle: "Required fields filled on Amazon listings", rankTitle: "Missing most", open };
  const b = { key: "specs-required-fields" as const, kind: "every-field" as const, title: "Every required field", subtitle: "Listings judged against Amazon's lists", rankTitle: "Missing most", open };
  if (req === "loading") return [{ id: "a", card: emptyCard(a, PENDING_FIGURE_WORD) }, { id: "b", card: emptyCard(b, PENDING_FIGURE_WORD) }];
  if (!req || req.judged === 0 || req.fieldsExpected <= 0) return [{ id: "a", card: emptyCard(a, NOT_AVAILABLE) }, { id: "b", card: emptyCard(b, NOT_AVAILABLE) }];
  const partial = requiredFieldsPartial(req) != null;
  const star = partial ? "*" : "";
  const types = judgedTypes(req);
  const judged = `Judged ${nOfM(req.judged, req.checked)} Amazon-checked listings against Amazon's required-field list for ${types === "judged" ? "their product type" : types}.`;
  const filled = pct(req.fieldsFound, req.fieldsExpected);
  // The Amazon Specs hero's band on the same share (requiredFieldPct, amazonSpecTone, X-03): Poor, Fair or Good.
  const tone = amazonSpecTone(requiredFieldPct(req) ?? filled);
  const status = dataStatusFromNode(tone);
  const ranks = missingRanks(req);
  const cardA: StoryCard = {
    ...a,
    subtitle: `Required fields filled on ${types} listings`,
    status: status ? { tone, word: DATA_STATUS_WORD[status] } : null,
    big: `${shareText(filled)}${star}`,
    share: filled,
    countLead: "",
    count: nOfM(req.fieldsFound, req.fieldsExpected),
    countUnit: " required fields filled",
    tip: `The Amazon Specs tab's completeness figure, the same N of M. ${judged}`,
    ranks,
    chart: { kind: "meter", value: filled, label: "Fields filled", tip: "Required fields filled across judged listings. No history of this figure is stored, so there is no trend line yet." },
  };
  const groups = missingGroups(req);
  const most = Math.max(1, ...groups.map((g) => g.count));
  const every = pct(req.complete, req.judged);
  const cardB: StoryCard = {
    ...b,
    subtitle: types === "judged" ? b.subtitle : `Listings judged against Amazon's list for ${types}`,
    status: null,
    big: `${shareText(every)}${star}`,
    share: every,
    countLead: "",
    count: nOfM(req.complete, req.judged, partial),
    countUnit: " listings have every field",
    tip: judged,
    ranks,
    chart: {
      kind: "bars",
      bars: groups.map((g) => ({ label: g.label, value: g.count / most, last: g.label === "0" })),
      label: "Listings by fields missing",
      tip: `Judged listings grouped by how many required fields they miss: ${groups.map((g) => `${g.label} missing, ${g.count}`).join("; ")}. The last bar is the big figure.`,
    },
  };
  return [{ id: "a", card: cardA }, { id: "b", card: cardB }];
}

/* ---------- AI Search Visibility: where cited links go ---------- */

/** The site types the card ranks, in the Citation Ecosystem's words. The brand's own share is the Citations satellite's hero. */
const SITE_TYPES = [
  { cls: "editorial", label: "Guides and blogs", tab: "Editorial" },
  { cls: "retailer", label: "Stores", tab: "Retailer" },
  { cls: "community", label: "Forums", tab: "Community" },
] as const;

/** The guides-and-blogs share of valid cited links in shopping answers, 0 to 100; null with no links. */
export function guideShare(calls: Parameters<typeof citationEvidence>[0], citations: Parameters<typeof citationEvidence>[1]): { share: number | null; guides: number; links: number } {
  const rows = citationEvidence(calls, citations, "commercial").rows;
  const guides = rows.filter((row) => row.sourceClass === "editorial").length;
  return { share: rows.length ? pct(guides, rows.length) : null, guides, links: rows.length };
}

/**
 * AI Search Visibility. A: guides and blogs as a share of every valid cited link (Citation
 * Ecosystem: Editorial), with a weekly line drawn on the page. B: the same share by engine.
 */
export function searchCandidates(ai: AiSearchRead): StoryCardCandidate[] {
  const open = { spokeId: "aeo", subTab: AI_TABS.citations };
  const base = { key: "aeo-guide-links" as const, title: "Where cited links go", subtitle: "Valid links cited in shopping answers", rankTitle: "Site types cited most", open, replaces: ["aeo-store-links" as const] };
  const a = { ...base, kind: "guide-links" as const };
  const b = { ...base, kind: "guide-links-by-engine" as const };
  const state = aiState(ai);
  if (state || ai.phase !== "ready") return [{ id: "a", card: emptyCard(a, state ?? NOT_AVAILABLE) }, { id: "b", card: emptyCard(b, state ?? NOT_AVAILABLE) }];
  const read = citationEvidence(ai.snapshot.calls, ai.snapshot.citations, "commercial");
  const links = read.rows.length;
  if (!links) return [{ id: "a", card: emptyCard(a, NOT_AVAILABLE) }, { id: "b", card: emptyCard(b, NOT_AVAILABLE) }];
  const count = (cls: string) => read.rows.filter((row) => row.sourceClass === cls).length;
  const guides = count("editorial");
  const ranks = ranked(
    SITE_TYPES.map((t) => ({ label: t.label, n: count(t.cls), text: shareText(pct(count(t.cls), links)), tip: `${nOfM(count(t.cls), links)} cited links (Citation Ecosystem: ${t.tab}).` }))
      .sort((x, y) => y.n - x.n)
      .filter((row) => row.n > 0),
  );
  const figure = {
    status: null,
    big: shareText(pct(guides, links)),
    share: pct(guides, links),
    countLead: "Guides and blogs: ",
    count: nOfM(guides, links),
    countUnit: " cited links",
    tip: "Guides and blogs (Citation Ecosystem: Editorial) as a share of every valid cited link in shopping answers, in the date pill's window.",
    ranks,
  };
  const engines = [...new Set(read.rows.map((row) => row.engine.toLowerCase()))].sort();
  const byEngine = engines.map((engine) => {
    const rows = read.rows.filter((row) => row.engine.toLowerCase() === engine);
    const n = rows.filter((row) => row.sourceClass === "editorial").length;
    return { label: engineLabel(engine), n, of: rows.length };
  });
  const bars = [...byEngine.map((e) => ({ label: e.label, value: pct(e.n, e.of) / 100, last: false })), { label: "All", value: pct(guides, links) / 100, last: true }];
  return [
    { id: "a", card: { ...a, ...figure } },
    {
      id: "b",
      card: {
        ...b,
        ...figure,
        chart: {
          kind: "bars",
          bars,
          label: "By engine, last bar all",
          tip: `Guides and blogs as a share of each engine's cited links: ${byEngine.map((e) => `${e.label} ${nOfM(e.n, e.of)}`).join(", ")}. The last bar is every engine together. Engines that return no links are left out.`,
        },
      },
    },
  ];
}

/* ---------- Competitive Radar: the top rival ---------- */

/** A rival's share of resolved unbranded answers, 0 to 100; null with none resolved. */
export function rivalShare(calls: Parameters<typeof competitorTallies>[0], rival: string): number | null {
  const tallies = competitorTallies(calls);
  const resolved = tallies[0]?.resolved ?? 0;
  if (!resolved) return null;
  return pct(tallies.find((t) => t.brand === rival)?.wins ?? 0, resolved);
}

/**
 * Competitive Radar. A: the top rival's share of resolved unbranded answers (Competitor Wins'
 * tallies), with a weekly line drawn on the page. B: the rival against the brand by category,
 * leaving out the categories the Summary story owns.
 */
export function radarCandidates(ai: AiSearchRead, brand: string, summaryCategories: readonly string[] = []): StoryCardCandidate[] {
  const open = { spokeId: "competitors", subTab: RADAR_TABS.wins };
  const base = { key: "competitors-top-rival" as const, subtitle: "Shopping questions that name no brand", open };
  const a = { ...base, kind: "top-rival" as const, title: "Top rival", rankTitle: "Recommended most" };
  const b = { ...base, kind: "head-to-head" as const, title: "Top rival", rankTitle: "By category" };
  const state = aiState(ai);
  if (state || ai.phase !== "ready") return [{ id: "a", card: emptyCard(a, state ?? NOT_AVAILABLE) }, { id: "b", card: emptyCard(b, state ?? NOT_AVAILABLE) }];
  const calls = ai.snapshot.calls;
  const tallies = competitorTallies(calls);
  const top = tallies[0];
  if (!top || !top.resolved) return [{ id: "a", card: emptyCard(a, NOT_AVAILABLE) }, { id: "b", card: emptyCard(b, NOT_AVAILABLE) }];
  // A-12: the window's Unbranded Discovery tally, as the Summary card and Category Battlecards mark it.
  const { answered, unread } = roleTally([...calls], "unbranded_discovery");
  const figure = {
    title: `${top.brand} in place of ${brand}`,
    status: null,
    big: shareText(pct(top.wins, top.resolved)),
    share: pct(top.wins, top.resolved),
    countLead: `AI recommended ${top.brand} in `,
    count: nOfM(top.wins, top.resolved),
    countUnit: " answers",
    tip: "Resolved answers to shopping questions that name no brand, in the date pill's window, that recommend this rival.",
    unread: { answered, unread },
    rival: top.brand,
  };
  const ranks = ranked(
    tallies.slice(0, 3).map((t) => ({ label: t.brand, n: t.wins, text: shareText(pct(t.wins, t.resolved)), tip: `Recommended in ${nOfM(t.wins, t.resolved)} resolved unbranded answers.` })),
  );
  const leads = periodCategoryLeads(calls).filter((lead) => !summaryCategories.includes(lead.key) && lead.resolved > 0);
  const h2h = leads
    .map((lead) => ({ lead, wins: top.byCategory.find((c) => c.category === lead.key)?.wins ?? 0 }))
    .filter((row) => row.wins > 0)
    .sort((x, y) => y.lead.resolved - x.lead.resolved || x.lead.label.localeCompare(y.lead.label))
    .slice(0, 3);
  const h2hRanks = ranked(
    h2h.map(({ lead, wins }) => ({
      label: lead.label,
      n: pct(wins, lead.resolved),
      text: `${shareText(pct(wins, lead.resolved))} / ${shareText(pct(lead.fenderLeads, lead.resolved))}`,
      tip: `AI recommended ${top.brand} in ${nOfM(wins, lead.resolved)} and ${brand} in ${nOfM(lead.fenderLeads, lead.resolved)} resolved ${lead.label} answers (Category Battlecards).`,
    })),
  );
  return [
    { id: "a", card: { ...a, ...figure, ranks } },
    { id: "b", card: { ...b, ...figure, rankTitle: `${top.brand} / ${brand} by category`, ranks: h2hRanks } },
  ];
}
