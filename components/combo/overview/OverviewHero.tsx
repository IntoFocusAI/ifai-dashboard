"use client";

import { ArrowRight } from "lucide-react";
import { StatusGlyph } from "@/components/v3/live/StatusMark";
import { brandName } from "@/lib/brand-copy";
import { SHOW_HEADER_TICKERS } from "@/lib/canvas-sdk/canvas-chrome-flags";
import type { CanvasMinimalMetric } from "@/lib/canvas-sdk/minimal-view-types";
import type { CanvasSpec } from "@/lib/canvas-sdk/types";
import { Figure, Term } from "@/components/combo/overview/OverviewParts";
import {
  ESTIMATE_METRICS,
  MONEY_BUBBLE,
  SCORE_METRICS,
  figureStatus,
  nodeById,
  spokeName as spokeTitle,
  tickersBesides,
} from "@/components/combo/overview/overview-data";

type Open = (spokeId: string, subTab?: string) => void;
type Props = { spec: CanvasSpec; metrics: Map<string, CanvasMinimalMetric>; onOpen: Open };

const TICKER_STATUS = { danger: "bad", warning: "okay", success: "good" } as const;

/** The spec's tickers as one compact "what changed" strip; each opens its tab. */
function Tickers({ spec, headline, onOpen }: { spec: CanvasSpec; headline?: string; onOpen: Open }) {
  // The map's flag: the ticker row stays hidden (no retail headline, AI win-rate pill or lift pill).
  if (!SHOW_HEADER_TICKERS) return null;
  const tickers = tickersBesides(spec, headline);
  if (!tickers.length) return null;
  return (
    <section className="ov-tickers" aria-label="What changed">
      {tickers.map((ticker) => (
        <button
          key={ticker.id}
          type="button"
          className={`ov-ticker ov-tone-${TICKER_STATUS[ticker.tone]}`}
          data-ov-ticker={ticker.id}
          disabled={!ticker.spokeId}
          onClick={() => ticker.spokeId && onOpen(ticker.spokeId, ticker.subTab)}
        >
          <StatusGlyph status={TICKER_STATUS[ticker.tone]} />
          <span className="ov-ticker-text">{ticker.label}</span>
          {ticker.spokeId ? <ArrowRight aria-hidden="true" size={13} /> : null}
        </button>
      ))}
    </section>
  );
}

function Score({ metric, onOpen }: { metric: CanvasMinimalMetric; onOpen: Open }) {
  const missing = metric.reading?.missing ?? null;
  const status = missing ? null : figureStatus(metric.tone, metric.value);
  return (
    <div className={`ov-score${status ? ` ov-score-${status}` : ""}`} data-ov-score={metric.id}>
      <Term title={metric.label} desc={metric.definition} className="ov-score-k">
        {metric.label}
      </Term>
      <Figure value={metric.value} status={status} title={metric.label} note={missing ?? metric.reading?.tip} />
      {metric.reading?.ratio ? <span className="ov-score-n">{metric.reading.ratio}</span> : null}
      <button type="button" className="combo-link ov-score-open" onClick={() => onOpen(metric.spokeId, metric.subTab)}>
        Open
      </button>
    </div>
  );
}

/** Phase 1 lift and Enterprise potential, labeled "analyst estimate", each opening its inputs. */
function Money({ spec, metrics, onOpen }: Props) {
  const estimates = ESTIMATE_METRICS.map((id) => metrics.get(id)).filter((m): m is CanvasMinimalMetric => !!m);
  const node = nodeById(spec, MONEY_BUBBLE);
  const lead = estimates[0];
  const value = lead?.value ?? node?.heroValue?.value;
  if (!value || !/\$/.test(value)) return null;
  const label = lead?.label ?? node?.heroValue?.label ?? "Phase 1 lift";
  const spokeId = lead?.spokeId ?? node?.spokeId ?? "suggestions";
  const subTab = lead?.subTab ?? "Revenue Estimates";
  return (
    <div className="ov-money" data-ov-money>
      <span className="combo-eyebrow">{label}</span>
      <Term title={label} desc={lead?.detail} className="ov-money-fig">
        {value}
      </Term>
      <span className="ov-est">analyst estimate</span>
      {estimates.slice(1).map((metric) => (
        <p key={metric.id} className="ov-money-more">
          <Term title={metric.label} desc={metric.detail} className="ov-money-more-fig">
            {metric.value}
          </Term>{" "}
          {metric.label} · <span className="ov-est">analyst estimate</span>
        </p>
      ))}
      <button type="button" className="combo-link ov-money-open" onClick={() => onOpen(spokeId, subTab)}>
        See the inputs, sources and formula <ArrowRight aria-hidden="true" size={13} />
      </button>
    </div>
  );
}

export function OverviewHero({ spec, metrics, onOpen }: Props) {
  const headline = spec.commandCenter?.summary?.trim() || undefined;
  // The first sentence leads; the rest of the standing summary reads under it.
  const split = headline ? headline.search(/(?<=[.!?])\s+(?=\S)/) : -1;
  const lead = split > 0 && headline ? headline.slice(0, split) : headline;
  const rest = split > 0 && headline ? headline.slice(split).trim() : null;
  const hub = nodeById(spec, "hub");
  const aiMeta = nodeById(spec, "spoke-aeo")?.meta;
  const scores = SCORE_METRICS.map((id) => metrics.get(id)).filter((m): m is CanvasMinimalMetric => !!m);
  return (
    <>
      <Tickers spec={spec} headline={headline} onOpen={onOpen} />
      <section className="ov-hero" aria-labelledby="ov-headline">
        <div className="ov-say">
          <p className="combo-eyebrow">
            {brandName()} · This week{aiMeta ? ` · AI search: ${aiMeta}` : ""}
          </p>
          <h1 id="ov-headline" className="ov-h1">
            {lead ?? hub?.title ?? brandName()}
          </h1>
          {rest ? <p className="ov-lede">{rest}</p> : null}
          {scores.length ? (
            <div className="ov-scores" aria-label="AI Consensus scores">
              {scores.map((metric) => (
                <Score key={metric.id} metric={metric} onOpen={onOpen} />
              ))}
            </div>
          ) : null}
          {hub?.spokeId && spec.spokes[hub.spokeId] ? (
            <button type="button" className="combo-link ov-hub-open" onClick={() => onOpen(hub.spokeId as string)}>
              Open the {spokeTitle(spec, hub.spokeId)} <ArrowRight aria-hidden="true" size={13} />
            </button>
          ) : null}
        </div>
        <Money spec={spec} metrics={metrics} onOpen={onOpen} />
      </section>
    </>
  );
}
