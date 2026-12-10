"use client";

// The Combo "This week" page: the map's hub, laid out as a calm page. Renders only the spec.
import { ArrowRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import "@/lib/canvas-sdk/canvas-sdk.css";
import "@/components/combo/overview/overview.css";
import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { TAB_PARAM, VIEW_PARAM } from "@/components/combo/shell/combo-nav";
import { CommandCenter } from "@/lib/canvas-sdk/CommandCenter";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { OverviewHero } from "@/components/combo/overview/OverviewHero";
import { OverviewKpis } from "@/components/combo/overview/OverviewKpis";
import { OverviewMiniMap } from "@/components/combo/overview/OverviewMiniMap";
import { SectionHead } from "@/components/combo/overview/OverviewParts";
import { AREA_STORIES, ComboStory } from "@/components/combo/story/ComboStory";
import { minimalMetrics } from "@/components/combo/overview/overview-data";

export type ComboOverviewProps = {
  spec: CanvasSpec;
  onOpen: (spokeId: string, subTab?: string) => void;
};

/** The full map keeps the client and every other parameter, minus the Combo-only keys. */
function mapHref(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(VIEW_PARAM);
  params.delete(TAB_PARAM);
  const query = params.toString();
  return `${DASHBOARD_PATH}${query ? `?${query}` : ""}`;
}

export function ComboOverview({ spec, onOpen }: ComboOverviewProps) {
  const metrics = useMemo(() => minimalMetrics(spec), [spec]);
  const search = useSearchParams().toString();
  const queue = spec.commandCenter;
  const queueSpoke = spec.spokes.suggestions ? "suggestions" : null;

  return (
    <main className="combo-page combo-ov" data-combo-overview>
      <OverviewHero spec={spec} metrics={metrics} onOpen={onOpen} />

      <section className="ov-glance" aria-labelledby="ov-glance-h">
        <SectionHead id="ov-glance-h" title="Where things stand" />
        <div className={`ov-glance-grid${spec.story ? " has-story" : ""}`}>
          {spec.story ? <ComboStory spec={spec} storyId="summary" onOpen={onOpen} className="combo-card ov-story-card" /> : null}
          <div className="combo-card ov-map-card">
            <OverviewMiniMap spec={spec} onOpen={onOpen} />
          </div>
          <OverviewKpis spec={spec} onOpen={onOpen} />
        </div>
      </section>

      {queue ? (
        <section className="ov-queue" aria-labelledby="ov-queue-h">
          <SectionHead id="ov-queue-h" title="Do this week">
            {queueSpoke ? (
              <button type="button" className="combo-link" onClick={() => onOpen(queueSpoke)}>
                See all action items <ArrowRight aria-hidden="true" size={13} />
              </button>
            ) : null}
          </SectionHead>
          {queue.desc ? <p className="ov-queue-note">{queue.desc}</p> : null}
          <CommandCenter spec={queue} onOpenItem={onOpen} />
        </section>
      ) : null}

      {spec.story ? (
        <section className="ov-areas" aria-labelledby="ov-areas-h">
          <SectionHead id="ov-areas-h" title="By area" />
          <div className="combo-story-grid">
            {AREA_STORIES.map((id) => (
              <ComboStory key={id} spec={spec} storyId={id} onOpen={onOpen} className="combo-card" />
            ))}
          </div>
        </section>
      ) : null}

      <section className="ov-foot">
        <p>
          Every table behind these figures sits on its area&apos;s page, each with Download CSV.
        </p>
        <a className="combo-btn" href={mapHref(search)} data-ov-all-data>
          Open the map view <ArrowRight aria-hidden="true" size={13} />
        </a>
      </section>
    </main>
  );
}
