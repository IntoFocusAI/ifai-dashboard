"use client";

import { useState } from "react";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { AiStaleMark } from "@/components/v3/live/ai-search/AiStaleMark";
import { CitationPieDisc, sliceColor } from "@/components/v3/live/ai-search/CitationPieDisc";
import { useEngineGroupRead } from "@/components/v3/live/ai-search/EngineGroupScope";
import { MixedScoringTip } from "@/components/v3/live/ai-search/MixedScoringTip";
import { competitorTallies } from "@/lib/ai-search/competitors";
import {
  competitorLeadPie,
  competitorWinsCount,
  competitorWinsStatus,
  WINS_GRAPH_MAX,
  WINS_GRAPH_TOP,
  winsGraphMarks,
} from "@/lib/ai-search/competitor-wins-lead";
import { headlineCompetitorWins } from "@/lib/ai-search/question-role";
import { pct, STATUS_COLOR, summarizeRun } from "@/lib/ai-search/summary";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";
import { formatInt } from "@/lib/fender-canvas/format";
import { hasMixedScoringMethods } from "@/lib/ai-search/window-display";
import { leadBrand } from "@/lib/brand-copy";

function brandKey(brand: string): string {
  return brand.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "other";
}

/** Compact hero: colored percentage, N of M, and the pie. It opens the tab's hero band (X-36). */
function HeroFigure({ snapshot, mixed }: { snapshot: AiSearchSnapshot; mixed: boolean }) {
  const summary = summarizeRun(snapshot);
  const competitorWins = summary.competitorWins;
  const resolved = summary.roles.unbranded.resolved;
  const pie = competitorLeadPie(competitorWins, resolved);
  if (resolved <= 0) return null;
  const status = competitorWinsStatus(competitorWins, resolved);
  const tip = pie
    ? `${formatInt(competitorWins)} competitor led. ${formatInt(resolved - competitorWins)} ${leadBrand()} led. Total ${formatInt(resolved)} resolved Unbranded Discovery answers.`
    : undefined;

  return (
    <div className="ai-competitor-hero" data-ai-competitor-hero="">
      <span className="ai-competitor-hero-row" data-ai-competitor-hero-row="">
        <span className="ai-competitor-hero-figures">
          <span
            className="ai-lead-figure"
            style={{ color: status ? STATUS_COLOR[status] : undefined }}
            data-ai-competitor-lead-figure=""
          >
            <MixedScoringTip mixed={mixed}>{pct(competitorWins, resolved)}</MixedScoringTip>
          </span>
          <AiStaleMark unread={summary.roles.unbranded} />
        </span>
        <span className="ai-competitor-hero-detail">
          <span className="retail-overview-hero-ratio" data-ai-competitor-ratio="">
            {competitorWinsCount(competitorWins, resolved)}
          </span>
          {status ? <StatusMark status={status} /> : null}
        </span>
        {pie ? (
          <CitationPieDisc
            pie={pie}
            sizeClass="citation-pie-disc citation-pie-disc-accuracy"
            tip={tip}
          />
        ) : null}
      </span>
    </div>
  );
}

/**
 * The rivals that led unbranded losses, largest win count first: the top 10, opening to 20. The
 * table below and its Download CSV list every rival.
 */
function WinsGraph({ snapshot }: { snapshot: AiSearchSnapshot }) {
  const [opened, setOpened] = useState(false);
  const brands = headlineCompetitorWins(snapshot.calls);
  const all = brands.length > 0 ? brands : competitorTallies(snapshot.calls).map((t) => ({ brand: t.brand, wins: t.wins }));
  if (all.length === 0) return null;
  const marks = winsGraphMarks(all, opened);
  const maxWins = Math.max(1, ...marks.map((mark) => mark.wins));
  const canOpen = all.length > WINS_GRAPH_TOP;

  return (
    <div className="content-box ai-competitor-graph" data-ai-competitor-graph="" style={{ marginTop: 0 }}>
      <ul className="ai-competitor-win-bars">
        {marks.map((mark) => (
          <li key={mark.brand} data-competitor-mark={mark.brand} data-competitor-wins={mark.wins}>
            <strong className="ai-competitor-win-name">{mark.brand}</strong>
            <span
              className="ai-competitor-win-track"
              role="img"
              aria-label={`${mark.brand}: ${formatInt(mark.wins)} wins`}
            >
              <span
                className="ai-competitor-win-fill"
                style={{
                  width: `${(100 * mark.wins) / maxWins}%`,
                  background: sliceColor(brandKey(mark.brand)),
                }}
              />
            </span>
            <span className="ai-competitor-win-count">
              {formatInt(mark.wins)} {mark.wins === 1 ? "win" : "wins"}
            </span>
          </li>
        ))}
      </ul>
      {canOpen ? (
        <div className="ai-competitor-graph-foot" data-ai-competitor-graph-foot="">
          <span data-ai-competitor-graph-count="">
            Top {formatInt(marks.length)} of {formatInt(all.length)} rivals
          </span>
          <button
            type="button"
            className="segmented-btn"
            aria-expanded={opened}
            data-ai-competitor-graph-toggle=""
            onClick={() => setOpened(!opened)}
          >
            {opened ? `Show ${formatInt(WINS_GRAPH_TOP)}` : `Show ${formatInt(Math.min(WINS_GRAPH_MAX, all.length))}`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The compact hero for the tab's hero band. It reads the selection narrowed by the Engines switch, so
 * it sits outside the scope's narrowed read. Nothing renders until a run has loaded.
 */
export function CompetitorWinsHero() {
  const { read } = useEngineGroupRead();
  if (read.phase !== "ready") return null;
  return <HeroFigure snapshot={read.snapshot} mixed={hasMixedScoringMethods(read.snapshot)} />;
}

/** One bar per rival that led (the top 10, opening to 20), when any competitor led. */
export function CompetitorWinsBars({ snapshot }: { snapshot: AiSearchSnapshot }) {
  return summarizeRun(snapshot).competitorWins > 0 ? <WinsGraph snapshot={snapshot} /> : null;
}
