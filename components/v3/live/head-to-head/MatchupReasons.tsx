"use client";

import { FigureTip } from "@/components/v3/live/FigureTip";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import { EvidenceLink } from "@/components/v3/live/ai-search/EvidenceLink";
import { COPY, TIPS } from "@/components/v3/live/head-to-head/copy";
import type { MatchupReadingsLoad } from "@/components/v3/live/head-to-head/useMatchupReadings";
import { AI_TABS, RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import { setEvidenceReturn } from "@/lib/canvas-sdk/evidence-return";
import { engineLabel } from "@/lib/ai-search/run-metrics";
import type { MatchupQuestion } from "@/lib/head-to-head/matchups";
import { countRulePicks, reasons, type Reason } from "@/lib/head-to-head/readings";
import { ownSideTerms } from "@/lib/head-to-head/client-words";

function day(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function Quotes({ heading, items, byCount, onOpen }: { heading: string; items: Reason[]; byCount: number; onOpen: () => void }) {
  return (
    <div className="h2h-reason-side">
      <div className="h2h-reason-heading">{heading}</div>
      {items.length === 0 ? (
        <p className="h2h-empty" data-h2h-by-count={byCount || undefined}>
          {byCount > 0 ? COPY.byCount(byCount) : COPY.noReason}
        </p>
      ) : (
        items.map((item) => (
          <blockquote key={item.callId} className="h2h-quote" data-h2h-quote={item.callId}>
            <p>&ldquo;{item.quote}&rdquo;</p>
            <footer>
              {engineLabel(item.engine)} · {day(item.calledAt)} ·{" "}
              <span onClickCapture={onOpen}>
                <EvidenceLink focus={{ field: "sim", value: item.openId }} tab={AI_TABS.simulations}>
                  {COPY.openAnswer}
                </EvidenceLink>
              </span>
            </footer>
          </blockquote>
        ))
      )}
    </div>
  );
}

/**
 * "In AI's own words": per question, up to two deciding sentences for each side, newest first, from
 * the A-12 readings of the answers in this selection. Nothing is reworded or summarised.
 */
export function MatchupReasons({
  load,
  questions,
  rivalKey,
  brand,
  rival,
  family,
  shown,
}: {
  load: MatchupReadingsLoad;
  questions: readonly MatchupQuestion[];
  rivalKey: string;
  brand: string;
  rival: string;
  family: ReadonlySet<string>;
  shown: ReadonlyMap<string, string>;
}) {
  const title = (
    <FigureTip title={TIPS.ownWords.title} desc={TIPS.ownWords.desc}>
      {COPY.reasonsTitle}
    </FigureTip>
  );
  if (load.phase !== "ready") {
    return (
      <div className="content-box h2h-reasons" data-h2h-reasons="">
        <div className="content-box-title">{title}</div>
        {load.phase === "pending" ? (
          <PendingRing />
        ) : (
          <FigureTip title="Not available*" desc={COPY.readingsFailedTip}>
            {COPY.readingsFailed}
          </FigureTip>
        )}
      </div>
    );
  }
  const own = questions.filter((q) => q.rivals.some((r) => r.key === rivalKey));
  const ownTerms = ownSideTerms();
  // "Open the answer" leaves a way back to this rival and question (C-05 return path).
  const remember = (questionKey: string) =>
    setEvidenceReturn({
      spokeId: "competitors",
      tab: RADAR_TABS.headToHead,
      label: COPY.backLabel(rival),
      focus: { field: "competitor", value: rival },
      anchor: `[data-h2h-reason-question="${questionKey}"]`,
    });
  return (
    <div className="content-box h2h-reasons" data-h2h-reasons="">
      <div className="content-box-title">{title}</div>
      {own.map((q) => (
        <div key={q.key} className="h2h-reason-question" data-h2h-reason-question={q.key}>
          <div className="h2h-reason-text">{q.text}</div>
          <div className="h2h-reason-sides">
            <Quotes
              heading={COPY.forRival(rival)}
              items={reasons(load.readings, q.key, { rivalKey, terms: [rival] }, shown)}
              byCount={countRulePicks(load.readings, q.key, { rivalKey }, shown)}
              onOpen={() => remember(q.key)}
            />
            <Quotes
              heading={COPY.forBrand(brand)}
              items={reasons(load.readings, q.key, { family, terms: ownTerms }, shown)}
              byCount={countRulePicks(load.readings, q.key, { family }, shown)}
              onOpen={() => remember(q.key)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
