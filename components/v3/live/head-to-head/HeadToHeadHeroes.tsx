"use client";

import { FigureTip } from "@/components/v3/live/FigureTip";
import { HeroCompact } from "@/components/v3/live/HeroBand";
import { StatusFigure } from "@/components/v3/live/StatusMark";
import { LEAD_STATUS_LABELS } from "@/lib/ai-search/category-on-track";
import {
  answeredOf,
  matchupStatus,
  resolvedOf,
  shareText,
  type MatchupTally,
  type NoBrandTally,
} from "@/lib/head-to-head/matchups";
import { MARK_STATUS, TIPS } from "@/components/v3/live/head-to-head/copy";

/** "Fender/Squier 12% of 255" with the On track, Tied or Behind mark; counts only under 10 answers. */
export function MatchupFigure({ tally, brand }: { tally: MatchupTally; brand: string }) {
  const status = matchupStatus(tally);
  const value = shareText(tally.brand, resolvedOf(tally));
  return (
    <StatusFigure
      status={status ? MARK_STATUS[status] : null}
      value={<FigureTip title={TIPS.share.title} desc={TIPS.share.desc(brand)}>{value}</FigureTip>}
      word={status ? LEAD_STATUS_LABELS[status] : undefined}
    />
  );
}

function MatchupDetails({ tally, rival }: { tally: MatchupTally; rival: string }) {
  return (
    <>
      <span className="h2h-hero-line">
        {rival} {shareText(tally.rival, resolvedOf(tally))}
      </span>
      {tally.another > 0 ? (
        <span className="h2h-hero-line">Another brand {shareText(tally.another, resolvedOf(tally))}</span>
      ) : null}
      <span className="h2h-hero-line">
        <FigureTip title={TIPS.noPick.title} desc={TIPS.noPick.desc}>
          No clear pick {tally.noPick.toLocaleString("en-US")} of {answeredOf(tally).toLocaleString("en-US")}
        </FigureTip>
      </span>
    </>
  );
}

function GroupHero({ heading, tip, tally, brand, rival, attr }: {
  heading: string;
  tip: { title: string; desc: string };
  tally: MatchupTally;
  brand: string;
  rival: string;
  attr: string;
}) {
  return (
    <HeroCompact
      attrs={{ [`data-h2h-hero-${attr}`]: "" }}
      heading={<FigureTip title={tip.title} desc={tip.desc}>{heading}</FigureTip>}
      figure={answeredOf(tally) > 0 ? <MatchupFigure tally={tally} brand={brand} /> : <span className="h2h-hero-none">No answers</span>}
      details={answeredOf(tally) > 0 ? <MatchupDetails tally={tally} rival={rival} /> : null}
    />
  );
}

/**
 * The tab's hero cards, side by side in one band (X-36): the matchup, live web and model memory
 * (decision 228). A rival no question names has one card: its share of answers that name no brand.
 * With a matchup, that share is in the lead sentence beside the cards.
 */
export function HeadToHeadHeroes({
  brand,
  rival,
  matchup,
  live,
  memory,
  noBrand,
}: {
  brand: string;
  rival: string;
  matchup: MatchupTally | null;
  live: MatchupTally;
  memory: MatchupTally;
  noBrand: NoBrandTally | null;
}) {
  return (
    <>
      {matchup ? (
        <>
          <GroupHero heading={`${brand} against ${rival}`} tip={TIPS.matchup(brand, rival)} tally={matchup} brand={brand} rival={rival} attr="matchup" />
          <GroupHero heading="Live web" tip={TIPS.liveWeb} tally={live} brand={brand} rival={rival} attr="live" />
          <GroupHero heading="Model memory" tip={TIPS.memory} tally={memory} brand={brand} rival={rival} attr="memory" />
        </>
      ) : null}
      {matchup ? null : (
        <HeroCompact
          attrs={{ "data-h2h-hero-no-brand": "" }}
          heading={<FigureTip title={TIPS.noBrand.title} desc={TIPS.noBrand.desc}>When shoppers name no brand</FigureTip>}
          figure={
            noBrand && noBrand.resolved > 0 ? (
              <span className="h2h-hero-figure">{shareText(noBrand.wins, noBrand.resolved)}</span>
            ) : (
              <span className="h2h-hero-none">Not available*</span>
            )
          }
          details={<span className="h2h-hero-line">answers recommend {rival}</span>}
        />
      )}
    </>
  );
}
