"use client";

import { LoadingMark } from "@/components/v3/live/LoadingMark";
import { useEffect, useState } from "react";
import { activeClientKey } from "@/lib/client/active-client";
import { getPublicCanvasSupabase } from "@/lib/supabase/canvas-client";
import type { AiCallRow } from "@/lib/ai-search/types";

/* FDD A-12: the evidence trail for one answer's reading: the brand it recommends, the rule that
   decided and the sentence that decides (read on open from public.ai_answer_readings_list). */

type Quote = { status: "loading" } | { status: "ready"; text: string | null } | { status: "failed" };

function usePickQuote(row: AiCallRow): Quote {
  const [quote, setQuote] = useState<Quote>({ status: "loading" });
  useEffect(() => {
    let live = true;
    if (!row.reading) return;
    const at = row.created_at ? Date.parse(row.created_at) : NaN;
    if (Number.isNaN(at)) {
      setQuote({ status: "failed" });
      return;
    }
    (async () => {
      try {
        const { data, error } = await getPublicCanvasSupabase().rpc("ai_answer_readings_list", {
          p_client_key: activeClientKey(),
          p_from: new Date(at).toISOString(),
          p_to: new Date(at + 1).toISOString(),
        });
        if (!live) return;
        if (error || !Array.isArray(data)) return setQuote({ status: "failed" });
        const hit = (data as Array<{ call_id?: string; pick_quote?: string | null }>).find((r) => r.call_id === row.id);
        setQuote({ status: "ready", text: hit?.pick_quote?.trim() || null });
      } catch {
        if (live) setQuote({ status: "failed" });
      }
    })();
    return () => {
      live = false;
    };
  }, [row.id, row.created_at, row.reading]);
  return quote;
}

export function ReadingRows({ row }: { row: AiCallRow }) {
  const reading = row.reading;
  const quote = usePickQuote(row);
  if (!reading) return null;
  const sentence =
    quote.status === "loading" ? <LoadingMark /> : quote.status === "failed" ? "Not available*" : (quote.text ?? "None stored");
  return (
    <>
      <tr><td>Recommended brand</td><td>{reading.recommended_brand ?? "No clear pick"}</td></tr>
      <tr><td>Deciding rule</td><td>{reading.pick_rule != null ? `Rule ${reading.pick_rule}` : "Not recorded"}{reading.certainty === "unsure" ? " (reader unsure)" : ""}</td></tr>
      <tr><td>Deciding sentence</td><td>{sentence}</td></tr>
    </>
  );
}
