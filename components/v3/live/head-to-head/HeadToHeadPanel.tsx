"use client";

import { useEffect, useMemo, useState } from "react";
import { FigureTip } from "@/components/v3/live/FigureTip";
import { HeroBand } from "@/components/v3/live/HeroBand";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import { AiReadGate, EmptyRows } from "@/components/v3/live/ai-search/AiReadGate";
import { EngineGroupScope } from "@/components/v3/live/ai-search/EngineGroupScope";
import { useEvidenceFocus } from "@/components/v3/live/ai-search/useEvidenceFocus";
import { COPY, TIPS } from "@/components/v3/live/head-to-head/copy";
import { HeadToHeadHeroes } from "@/components/v3/live/head-to-head/HeadToHeadHeroes";
import { MatchupEngineTable, MatchupQuestionsTable } from "@/components/v3/live/head-to-head/MatchupTables";
import { MatchupReasons } from "@/components/v3/live/head-to-head/MatchupReasons";
import { useMatchupReadings } from "@/components/v3/live/head-to-head/useMatchupReadings";
import "@/components/v3/live/head-to-head/head-to-head.css";
import { RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import { resolvedUnbrandedDiscovery } from "@/lib/ai-search/competitors";
import { takeEvidenceRestore } from "@/lib/canvas-sdk/evidence-return";
import type { AiSearchSnapshot } from "@/lib/ai-search/types";
import { leadBrand } from "@/lib/brand-copy";
import { matchupModel } from "@/lib/head-to-head/client-words";
import { shownCalls } from "@/lib/head-to-head/readings";
import {
  brandKey,
  engineRows,
  groupTally,
  leadSentence,
  rivalCalls,
  splitByReading,
  tallyCalls,
  type PickerRival,
} from "@/lib/head-to-head/matchups";

/** Chips shown before the rest move into the "More rivals" menu, so the matchup stays above the fold (X-36). */
const PICKER_CHIPS = 8;

function RivalPicker({ rivals, selected, onPick }: { rivals: PickerRival[]; selected: string; onPick: (key: string) => void }) {
  const chips = rivals.slice(0, PICKER_CHIPS);
  const more = rivals.slice(PICKER_CHIPS);
  return (
    <div className="h2h-picker" role="group" aria-label={COPY.pickerLabel} data-h2h-picker="">
      <FigureTip title={TIPS.picker.title} desc={TIPS.picker.desc}>
        <span className="h2h-picker-label">{COPY.pickerLabel}</span>
      </FigureTip>
      {chips.map((r) => (
        <button
          key={r.key}
          type="button"
          className={`segmented-btn h2h-chip${r.key === selected ? " active" : ""}`}
          aria-pressed={r.key === selected}
          data-h2h-rival={r.key}
          onClick={() => onPick(r.key)}
        >
          {r.name}
          {r.headToHead ? <span className="h2h-chip-tag">{COPY.headToHeadTag}</span> : null}
        </button>
      ))}
      {more.length > 0 ? (
        <select
          className={`h2h-more${more.some((r) => r.key === selected) ? " active" : ""}`}
          aria-label={COPY.moreRivals(more.length)}
          data-h2h-more=""
          value={more.some((r) => r.key === selected) ? selected : ""}
          onChange={(event) => event.target.value && onPick(event.target.value)}
        >
          <option value="">{COPY.moreRivals(more.length)}</option>
          {more.map((r) => (
            <option key={r.key} value={r.key}>
              {r.headToHead ? `${r.name} (${COPY.headToHeadTag})` : r.name}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}

const NO_READINGS: never[] = [];

function Body({ snapshot }: { snapshot: AiSearchSnapshot }) {
  const brand = leadBrand();
  const load = useMatchupReadings(snapshot.calls);
  const readings = load.phase === "ready" ? load.readings : NO_READINGS;
  const model = useMemo(() => matchupModel(snapshot.calls, readings), [snapshot.calls, readings]);
  const focus = useEvidenceFocus();
  const focused = focus?.field === "competitor" ? brandKey(focus.value) : "";
  const [picked, setPicked] = useState("");
  const choice = [picked, focused].find((key) => key && model.picker.some((r) => r.key === key));
  const rival = model.picker.find((r) => r.key === choice) ?? model.picker[0] ?? null;

  const view = useMemo(() => {
    if (!rival) return null;
    const { read: calls, unread } = splitByReading(rivalCalls(snapshot.calls, model.questions, rival.key));
    const engines = engineRows(calls, rival.key);
    const resolved = resolvedUnbrandedDiscovery([...snapshot.calls]).length;
    const wins = model.noBrand.find((t) => t.key === rival.key)?.wins ?? 0;
    return {
      calls,
      matchup: rival.headToHead ? tallyCalls(calls, rival.key) : null,
      unread,
      live: groupTally(engines, "search"),
      memory: groupTally(engines, "api"),
      noBrand: { key: rival.key, wins, resolved },
      shown: shownCalls(snapshot.calls),
    };
  }, [rival, snapshot.calls, model]);

  // Back from "Open the answer": scroll to the question the viewer left, once the sentences are drawn.
  const ready = load.phase !== "pending" && rival != null;
  useEffect(() => {
    if (!ready) return;
    const restore = takeEvidenceRestore("competitors", RADAR_TABS.headToHead);
    if (!restore?.anchor) return;
    const anchor = restore.anchor;
    const timer = window.setTimeout(() => document.querySelector(anchor)?.scrollIntoView({ block: "center" }), 150);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (load.phase === "pending") return <PendingRing />;
  if (!rival || !view) {
    return <EmptyRows>{COPY.noRivals}</EmptyRows>;
  }

  return (
    <div className="h2h-body" data-h2h-body="" data-h2h-selected={rival.key}>
      <RivalPicker rivals={model.picker} selected={rival.key} onPick={setPicked} />
      <HeroBand
        heroes={
          <HeadToHeadHeroes
            brand={brand}
            rival={rival.name}
            matchup={view.matchup}
            live={view.live}
            memory={view.memory}
            noBrand={view.noBrand}
            unread={view.unread}
          />
        }
        notes={
          <p className="h2h-lead" data-h2h-lead="">
            {leadSentence(brand, rival.name, view.matchup, view.noBrand)}
          </p>
        }
        bandAttrs={{ "data-h2h-band": "" }}
      />
      {view.matchup ? (
        <>
          <div className="h2h-tables">
            <div className="content-box h2h-questions" data-h2h-questions="">
              <div className="content-box-title">
                <FigureTip title={TIPS.matchup(brand, rival.name).title} desc={TIPS.matchup(brand, rival.name).desc}>
                  {COPY.questionsTitle(brand, rival.name)}
                </FigureTip>
              </div>
              <MatchupQuestionsTable calls={view.calls} questions={model.questions} rivalKey={rival.key} brand={brand} rival={rival.name} />
            </div>
            <div className="content-box h2h-engines" data-h2h-engines="">
              <div className="content-box-title">{COPY.enginesTitle}</div>
              <MatchupEngineTable calls={view.calls} rivalKey={rival.key} brand={brand} rival={rival.name} />
            </div>
          </div>
          <MatchupReasons
            load={load}
            questions={model.questions}
            rivalKey={rival.key}
            brand={brand}
            rival={rival.name}
            family={model.words.family}
            shown={view.shown}
          />
        </>
      ) : null}
    </div>
  );
}

/** FDD C-05: the Competitive Radar Head to head tab, under the date pill and the engine switch. */
export function HeadToHeadPanel() {
  return (
    <div className="h2h-tab" data-h2h-tab="">
      <EngineGroupScope>
        <AiReadGate>{(snapshot) => <Body snapshot={snapshot} />}</AiReadGate>
      </EngineGroupScope>
    </div>
  );
}
