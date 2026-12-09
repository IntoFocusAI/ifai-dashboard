"use client";

import { useEffect, useMemo, useState } from "react";
import { callSpan } from "@/lib/ai-search/answer-readings";
import type { AiCallRow } from "@/lib/ai-search/types";
import { activeClientKey } from "@/lib/client/active-client";
import { candidateQuestions } from "@/lib/head-to-head/matchups";
import { ownSideTest } from "@/lib/head-to-head/client-words";
import { readMatchupReadings, type MatchupReading, type MatchupReadingsClient } from "@/lib/head-to-head/readings";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";

export type MatchupReadingsLoad =
  | { phase: "pending" }
  | { phase: "ready"; readings: MatchupReading[] }
  | { phase: "failed"; message: string };

/** One read per client, questions and window, shared by every render of the tab. */
const reads = new Map<string, Promise<MatchupReading[]>>();

function readOnce(clientKey: string, keys: string[], from: string, to: string): Promise<MatchupReading[]> {
  const id = `${clientKey}|${keys.join(",")}|${from}|${to}`;
  const known = reads.get(id);
  if (known) return known;
  const client = getPublicCanvasSupabase() as unknown as MatchupReadingsClient;
  const read = readMatchupReadings(client, clientKey, keys, from, to);
  reads.set(id, read);
  read.catch(() => reads.delete(id));
  return read;
}

/** The A-12 readings of the window's candidate matchup questions (brands named, deciding sentences). */
export function useMatchupReadings(calls: readonly AiCallRow[]): MatchupReadingsLoad {
  const keys = useMemo(() => candidateQuestions(calls, ownSideTest()).map((q) => q.key).sort(), [calls]);
  const span = useMemo(() => callSpan(calls), [calls]);
  const id = `${keys.join(",")}|${span?.from ?? ""}|${span?.to ?? ""}`;
  const [load, setLoad] = useState<{ id: string; value: MatchupReadingsLoad }>({ id: "", value: { phase: "pending" } });

  useEffect(() => {
    let live = true;
    if (!span || keys.length === 0) return;
    readOnce(activeClientKey(), keys, span.from, span.to).then(
      (readings) => live && setLoad({ id, value: { phase: "ready", readings } }),
      (error: unknown) => live && setLoad({ id, value: { phase: "failed", message: String(error) } }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- id names keys and span
  }, [id]);

  if (!span || keys.length === 0) return { phase: "ready", readings: [] };
  return load.id === id ? load.value : { phase: "pending" };
}
