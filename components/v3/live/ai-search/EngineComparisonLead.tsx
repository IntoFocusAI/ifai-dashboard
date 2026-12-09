"use client";

import { HeroCompact } from "@/components/v3/live/HeroBand";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { AiStaleMark } from "@/components/v3/live/ai-search/AiStaleMark";
import { AiTerm } from "@/components/v3/live/ai-search/AiTerm";
import { CitationPieDisc, type PieDiscInput } from "@/components/v3/live/ai-search/CitationPieDisc";
import { EvidenceLink } from "@/components/v3/live/ai-search/EvidenceLink";
import { MixedScoringTip } from "@/components/v3/live/ai-search/MixedScoringTip";
import { UnreadMark } from "@/components/v3/live/ai-search/UnreadMark";
import { AI_TABS } from "@/lib/ai-search/canvas-surfaces";
import type { AiTermKey } from "@/lib/ai-search/definitions";
import {
  HEADLINE_ROLES,
  sumRoleTallies,
  type HeadlineRole,
  type RoleGroupTally,
} from "@/lib/ai-search/question-role";
import {
  BRANDED_RATE_BANDS,
  leadRateTip,
  roleRateLead,
  UNBRANDED_RATE_BANDS,
} from "@/lib/ai-search/summary";
import type { OutcomeTally } from "@/lib/ai-search/run-metrics";
import { formatInt } from "@/lib/fender-canvas/format";
import { leadBrand } from "@/lib/brand-copy";

const ROLE_TERMS: Record<HeadlineRole, AiTermKey> = {
  unbranded_discovery: "Unbranded Discovery",
  branded_consideration: "Branded Consideration",
};

const ROLE_BANDS: Record<HeadlineRole, { redBelow: number; greenAbove: number }> = {
  unbranded_discovery: UNBRANDED_RATE_BANDS,
  branded_consideration: BRANDED_RATE_BANDS,
};

const ROLE_TITLES: Record<HeadlineRole, string> = {
  unbranded_discovery: "Unbranded Discovery",
  branded_consideration: "Branded Consideration",
};

/** The hero pie for a rate: brand leads against the rest of the resolved answers. */
export function ratePie(id: string, title: string, tally: Pick<OutcomeTally, "fenderWins" | "resolved">): PieDiscInput {
  const rest = tally.resolved - tally.fenderWins;
  return {
    id,
    title,
    total: tally.resolved,
    totalLabel: "resolved answers",
    slices: [
      { key: "fender", label: `${leadBrand()} leads`, count: tally.fenderWins },
      { key: "other", label: "Rest of resolved answers", count: rest },
    ].filter((slice) => slice.count > 0),
  };
}

function RateSide({ role, tally, mixed }: { role: HeadlineRole; tally: OutcomeTally; mixed: boolean }) {
  const lead = roleRateLead(tally, ROLE_BANDS[role]);
  const title = ROLE_TITLES[role];
  const term = <AiTerm term={ROLE_TERMS[role]}>{title}</AiTerm>;
  if (lead.rate == null || lead.color == null) {
    return (
      <div data-ai-role={role}>
        <div>{term}</div>
        <span className="ai-lead-figure" data-ai-lead-figure={role}>
          No resolved answers
          <UnreadMark tally={tally} />
        </span>
      </div>
    );
  }
  // X-36: the status sits beside the figure and pie. Round 3b (Brian Magazu, 8 Dec 2026): on this
  // tab the N of M lives in the percentage's tooltip only, to save space, and the percentage opens the
  // role's resolved answers on Run Details (the rows the N of M line used to open).
  return (
    <HeroCompact
      attrs={{ "data-ai-role": role }}
      heading={term}
      figure={
        <>
          <span className="ai-lead-figure" style={{ color: lead.color }} data-ai-win-rate={role} data-ai-lead-figure={role}>
            <EvidenceLink focus={{ field: "role", value: `${role}/resolved` }} tab={AI_TABS.simulations}>
              <MixedScoringTip mixed={mixed} basis={{ label: `${title} rate`, note: leadRateTip(tally) }}>
                {lead.rate}
              </MixedScoringTip>
            </EvidenceLink>
            <UnreadMark tally={tally} />
          </span>
          <AiStaleMark />
          <CitationPieDisc
            pie={ratePie(`engine-${role}`, title, tally)}
            tip={pieTip(tally)}
          />
        </>
      }
      details={lead.status ? <StatusMark status={lead.status} /> : null}
    />
  );
}

/** The pie's tooltip: the same counts the percentage's tooltip gives, by slice. */
export function pieTip(tally: Pick<OutcomeTally, "fenderWins" | "resolved">): string {
  return `${formatInt(tally.fenderWins)} ${leadBrand()} leads. ${formatInt(tally.resolved - tally.fenderWins)} rest of resolved answers. Total ${formatInt(tally.resolved)} resolved answers.`;
}

/** Selection totals for the two rates, same numbers the engine table rows add up to. */
export function EngineComparisonLead({ engines, mixed }: { engines: readonly RoleGroupTally[]; mixed: boolean }) {
  return (
    <div className="metric-grid-2" data-ai-engine-comparison-lead="">
      {HEADLINE_ROLES.map((role) => (
        <RateSide key={role} role={role} tally={sumRoleTallies(engines, role)} mixed={mixed} />
      ))}
    </div>
  );
}
