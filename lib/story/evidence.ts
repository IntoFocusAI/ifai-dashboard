/**
 * ST-01 evidence rows: each a plain label, then "{N} of {M}" (spec section 2). Every AI figure
 * reads the date-pill window's calls (decision 83). Pure: brand words are passed in.
 */

import { LEAD_STATUS_LABELS, type CategoryLead } from "@/lib/ai-search/category-on-track";
import { citationEvidence } from "@/lib/ai-search/citations";
import { callOutcome } from "@/lib/ai-search/run-metrics";
import { questionRole } from "@/lib/ai-search/question-role";
import { summarizeRun } from "@/lib/ai-search/summary";
import { AI_TABS, RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import type { AiSearchRead } from "@/lib/ai-search/types";
import { rivalLedSources } from "@/lib/estimates/ai-slices";
import { formatInt } from "@/lib/fender-canvas/format";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";
import type { StoryEvidence, StoryFigureKey, StoryOpen } from "@/lib/story/types";

export const NOT_AVAILABLE = "Not available*";

export const nOfM = (n: number, m: number, partial = false) => `${formatInt(n)}${partial ? "*" : ""} of ${formatInt(m)}`;

export function row(key: StoryFigureKey, label: string, figure: string, open: StoryOpen, extra: Partial<StoryEvidence> = {}): StoryEvidence {
  return { key, label, figure, tone: "neutral", statusWord: null, tip: null, open, ...extra };
}

/** The pending or failed figure for a row that reads the AI window. */
export function aiState(ai: AiSearchRead): string | null {
  if (ai.phase === "loading") return PENDING_FIGURE_WORD;
  if (ai.phase !== "ready") return NOT_AVAILABLE;
  return null;
}

const BATTLECARDS = { spokeId: "competitors", subTab: RADAR_TABS.battlecards };

/** Summary rows 1 and 2: how often AI recommends the brand in the headline's lost and won categories. */
export function categoryRow(key: "summary-lost-named-first" | "summary-won-named-first", lead: CategoryLead, brand: string): StoryEvidence {
  const tone = lead.status === "behind" ? "danger" : lead.status === "on_track" ? "success" : "neutral";
  const rival = lead.topRival ? ` AI recommended ${lead.topRival.brand} in ${nOfM(lead.topRival.wins, lead.resolved)}.` : "";
  return row(key, `AI recommends ${brand} in ${lead.label} answers`, nOfM(lead.fenderLeads, lead.resolved), BATTLECARDS, {
    tone,
    statusWord: LEAD_STATUS_LABELS[lead.status],
    tip: `Resolved answers to ${lead.label} shopping questions that name no brand, in the date pill's window.${rival}`,
  });
}

/** AI Search Visibility rows: the citation chain's step 2, the store share of links, the top site. */
export function aeoRows(ai: AiSearchRead): { rows: StoryEvidence[]; topClass: string | null } {
  const open = { spokeId: "aeo", subTab: AI_TABS.citations };
  const state = aiState(ai);
  if (state || ai.phase !== "ready") {
    return {
      rows: [
        row("aeo-answers-with-sources", "Answers that showed sources", state ?? NOT_AVAILABLE, open),
        row("aeo-store-links", "Cited links that go to stores", state ?? NOT_AVAILABLE, open),
        row("aeo-top-site", "Most cited site", state ?? NOT_AVAILABLE, open),
      ],
      topClass: null,
    };
  }
  const read = citationEvidence(ai.snapshot.calls, ai.snapshot.citations, "commercial");
  const links = read.rows.length;
  const byClass = new Map<string, number>();
  const answersBySite = new Map<string, Set<string>>();
  for (const r of read.rows) {
    byClass.set(r.sourceClass, (byClass.get(r.sourceClass) ?? 0) + 1);
    const set = answersBySite.get(r.domain) ?? new Set<string>();
    set.add(r.simulationId);
    answersBySite.set(r.domain, set);
  }
  const stores = byClass.get("retailer") ?? 0;
  const top = [...answersBySite.entries()]
    .map(([domain, set]) => ({ domain, answers: set.size }))
    .sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain))[0];
  const named = ["retailer", "editorial", "community", "fender_owned"];
  const topClass =
    [...byClass.entries()].filter(([cls]) => named.includes(cls)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  return {
    rows: [
      row("aeo-answers-with-sources", "Answers that showed sources", read.answered > 0 ? `${nOfM(read.answersWithCitation, read.answered)} shopping answers` : NOT_AVAILABLE, open),
      row("aeo-store-links", "Cited links that go to stores", links > 0 ? `${nOfM(stores, links)} cited links` : NOT_AVAILABLE, open, {
        tip: "Store sites, including Amazon and dealers, as a share of every valid cited link in shopping answers.",
      }),
      row("aeo-top-site", top ? `Most cited site: ${top.domain}` : "Most cited site", top ? `in ${nOfM(top.answers, read.answered)} answers` : NOT_AVAILABLE, open),
    ],
    topClass,
  };
}

/** The rival-led unbranded answers: the top rival, and the guide cited most in them. */
export function radarRows(ai: AiSearchRead, rivalIsBubbleHero: boolean): { rows: StoryEvidence[]; rival: string | null; guides: boolean } {
  const open = { spokeId: "competitors", subTab: RADAR_TABS.wins };
  const state = aiState(ai);
  if (state || ai.phase !== "ready") {
    return {
      rows: [row("competitors-top-rival", "AI recommends the top rival", state ?? NOT_AVAILABLE, open), row("competitors-top-guide", "Top guide in answers a rival led", state ?? NOT_AVAILABLE, open)],
      rival: null,
      guides: false,
    };
  }
  const s = summarizeRun(ai.snapshot);
  const top = s.topCompetitor;
  const rivalLed = ai.snapshot.calls.filter((call) => questionRole(call) === "unbranded_discovery" && callOutcome(call) === "competitor_win").length;
  const guide = rivalLedSources(ai.snapshot).publications[0] ?? null;
  const rows: StoryEvidence[] = [];
  // When no category reads Behind, the Radar bubble's hero is this same share: the column leaves it out.
  if (top && !rivalIsBubbleHero) {
    rows.push(row("competitors-top-rival", `AI recommends ${top.brand}`, `in ${nOfM(top.wins, top.resolved)} unbranded answers`, open));
  }
  if (guide && rivalLed > 0) {
    rows.push(
      row("competitors-top-guide", `${guide.domain} cited`, `in ${nOfM(guide.sources, rivalLed)} answers a rival led`, open, {
        tip: "Guides and blogs: editorial sites cited in the unbranded answers that named a rival first.",
      }),
    );
  }
  return { rows, rival: top?.brand ?? null, guides: Boolean(guide) };
}
