"use client";

import type { ReactNode } from "react";
import { HeroCompact } from "@/components/v3/live/HeroBand";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { AiStaleMark } from "@/components/v3/live/ai-search/AiStaleMark";
import { AiTerm } from "@/components/v3/live/ai-search/AiTerm";
import { CitationPieDisc, type PieDiscInput } from "@/components/v3/live/ai-search/CitationPieDisc";
import { MixedScoringTip } from "@/components/v3/live/ai-search/MixedScoringTip";
import { UnreadMark } from "@/components/v3/live/ai-search/UnreadMark";
import type { AiTermKey } from "@/lib/ai-search/definitions";
import {
  BRANDED_RATE_BANDS,
  leadRateTip,
  roleRateLead,
  summarizeRun,
  UNBRANDED_RATE_BANDS,
} from "@/lib/ai-search/summary";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";
import type { RoleTally } from "@/lib/ai-search/question-role";
import { formatInt } from "@/lib/fender-canvas/format";
import { hasMixedScoringMethods } from "@/lib/ai-search/window-display";
import { leadBrand } from "@/lib/brand-copy";

function ratePie(
  id: string,
  title: string,
  tally: Pick<RoleTally, "fenderWins" | "resolved">,
): PieDiscInput {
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

type Role = "unbranded_discovery" | "branded_consideration";

function RateSide({
  role,
  term,
  label,
  tally,
  bands,
  pieId,
  mixed,
  details,
}: {
  role: Role;
  term: AiTermKey;
  label: string;
  tally: RoleTally;
  bands: { redBelow: number; greenAbove: number };
  pieId: string;
  mixed: boolean;
  /** Lines beside the figure and pie: the card then takes the compact hero layout (X-36). */
  details?: ReactNode;
}) {
  const lead = roleRateLead(tally, bands);
  const heading = <AiTerm term={term}>{label}</AiTerm>;
  const measured = lead.rate != null && lead.color != null;
  const figure = measured ? (
    <>
      <span
        className="ai-lead-figure"
        style={{ color: lead.color ?? undefined }}
        data-ai-win-rate={role}
        data-ai-lead-figure={role}
      >
        <MixedScoringTip mixed={mixed} basis={{ label: `${label} rate`, note: leadRateTip(tally) }}>
          {lead.rate}
        </MixedScoringTip>
        <UnreadMark tally={tally} />
      </span>
      <AiStaleMark />
      <CitationPieDisc
        pie={ratePie(pieId, label, tally)}
        tip={`${formatInt(tally.fenderWins)} ${leadBrand()} leads. ${formatInt(tally.resolved - tally.fenderWins)} rest of resolved answers. Total ${formatInt(tally.resolved)} resolved answers.`}
      />
    </>
  ) : (
    <span className="ai-lead-figure" data-ai-lead-figure={role}>
      No resolved answers
      <UnreadMark tally={tally} />
    </span>
  );
  const status = measured && lead.status ? <StatusMark status={lead.status} /> : null;
  if (details !== undefined) {
    return (
      <HeroCompact
        attrs={{ "data-ai-role": role }}
        heading={heading}
        figure={figure}
        details={
          <>
            {status}
            {details}
          </>
        }
      />
    );
  }
  return (
    <div data-ai-role={role}>
      <div>{heading}</div>
      {measured ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>{figure}</div>
          {status}
        </>
      ) : (
        figure
      )}
    </div>
  );
}

/** Two lead rates for the tab snapshot: Unbranded Discovery and Branded Consideration. */
export function RunDetailsLead({
  snapshot,
  details,
}: {
  snapshot: AiSearchSnapshot;
  /** Lines beside each rate's figure and pie (Category Battlecards' compact hero band, X-36). */
  details?: Partial<Record<Role, ReactNode>>;
}) {
  const roles = summarizeRun(snapshot).roles;
  const mixed = hasMixedScoringMethods(snapshot);
  return (
    <div className="metric-grid-2" data-ai-run-details-lead="">
      <RateSide
        role="unbranded_discovery"
        term="Unbranded Discovery"
        label="Unbranded Discovery"
        tally={roles.unbranded}
        bands={UNBRANDED_RATE_BANDS}
        pieId="role-unbranded"
        mixed={mixed}
        details={details?.unbranded_discovery}
      />
      <RateSide
        role="branded_consideration"
        term="Branded Consideration"
        label="Branded Consideration"
        tally={roles.branded}
        bands={BRANDED_RATE_BANDS}
        pieId="role-branded"
        mixed={mixed}
        details={details?.branded_consideration}
      />
    </div>
  );
}
