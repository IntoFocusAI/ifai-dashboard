"use client";

import { ArrowRight } from "lucide-react";
import type { CanvasNode, CanvasSpec } from "@/lib/canvas-sdk/types";
import { Figure } from "@/components/combo/overview/OverviewParts";
import { KPI_BUBBLES, figureNote, figureStatus, nodeById } from "@/components/combo/overview/overview-data";

type Open = (spokeId: string, subTab?: string) => void;

/** One tile per main bubble: the same hero figure, status, asterisk and note the map shows. */
function Tile({ node, onOpen }: { node: CanvasNode; onOpen: Open }) {
  const hero = node.heroValue;
  const value = hero?.value ?? node.stats[0] ?? "";
  const status = figureStatus(node.status, value);
  const rawSub = hero?.label || (hero ? node.stats[0] : node.stats[1]);
  const sub = rawSub && rawSub !== value ? rawSub : null;
  const meta = node.meta && node.meta !== node.title ? node.meta : null;
  const open = () => node.spokeId && onOpen(node.spokeId, node.subTab);
  return (
    <article
      className={`combo-card ov-tile${status ? ` ov-tile-${status}` : ""}`}
      data-ov-tile={node.id}
      onClick={(event) => {
        // A click on the figure's tooltip term or the button handles itself.
        if ((event.target as Element).closest("button")) return;
        open();
      }}
    >
      <span className="combo-eyebrow">{node.title}</span>
      <Figure value={value} status={status} title={node.title} note={figureNote(node)} className={`ov-tile-figure${/\d/.test(value) ? "" : " is-text"}`} />
      {sub ? <span className="ov-tile-label">{sub}</span> : null}
      {meta ? <span className="ov-tile-meta">{meta}</span> : null}
      {node.spokeId ? (
        <button type="button" className="combo-link ov-open" onClick={open}>
          Open <ArrowRight aria-hidden="true" size={13} />
        </button>
      ) : null}
    </article>
  );
}

export function OverviewKpis({ spec, onOpen }: { spec: CanvasSpec; onOpen: Open }) {
  const nodes = KPI_BUBBLES.map((id) => nodeById(spec, id)).filter((n): n is CanvasNode => !!n);
  if (!nodes.length) return null;
  return (
    <div className="ov-tiles" aria-label="Headline figures by area">
      {nodes.map((node) => (
        <Tile key={node.id} node={node} onOpen={onOpen} />
      ))}
    </div>
  );
}
