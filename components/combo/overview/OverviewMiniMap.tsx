"use client";

import type { KeyboardEvent } from "react";
import { DATA_STATUS_MARK_PATH, DATA_STATUS_WORD } from "@/lib/canvas-sdk/data-status";
import type { CanvasNode, CanvasSpec } from "@/lib/canvas-sdk/types";
import { brandName } from "@/lib/brand-copy";
import {
  figureNote,
  figureStatus,
  miniMapEdges,
  miniMapNodes,
} from "@/components/combo/overview/overview-data";

type Open = (spokeId: string, subTab?: string) => void;

/** Bubbles draw at this share of their map radius so the small map breathes. */
const SHRINK = 0.78;
const PAD = 24;

/** Plain-language hover text: the figure, its label, the note behind an asterisk, and the run. */
function hoverText(node: CanvasNode): string {
  const hero = node.heroValue;
  const parts = [
    hero?.value && hero.label ? `${hero.value} ${hero.label}.` : hero?.value,
    node.stats.filter(Boolean).join(" · "),
    node.meta,
    figureNote(node),
    node.spokeId ? "Click to open." : null,
  ];
  return parts.filter(Boolean).join(" ");
}

function MapNode({ node, onOpen }: { node: CanvasNode; onOpen: Open }) {
  const r = node.r * SHRINK;
  const isHub = node.variant === "hub";
  const hero = node.heroValue;
  const value = hero?.value ?? node.stats[0];
  const status = isHub ? null : figureStatus(node.status, value);
  const title = isHub ? brandName() : node.title;
  const dashed = !isHub && node.status === "neutral";
  const open = () => node.spokeId && onOpen(node.spokeId, isHub ? undefined : node.subTab);
  const onKey = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };
  const desc = hoverText(node);
  const markY = 40;
  return (
    <g
      className={`ov-map-node${isHub ? " is-hub" : ""}${status ? ` ov-tone-${status}` : ""}`}
      transform={`translate(${node.x} ${node.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${title}. ${desc}`}
      data-ifai-tooltip-title={title}
      data-ifai-tooltip-desc={desc || title}
      data-ov-map-node={node.id}
      onClick={open}
      onKeyDown={onKey}
    >
      <circle r={r} className={`ov-map-ring${dashed ? " is-dashed" : ""}`} />
      {isHub ? (
        <text className="ov-map-hub-title" textAnchor="middle" dy="10">
          {title}
        </text>
      ) : (
        <>
          <text className="ov-map-title" textAnchor="middle" y={-26}>
            {title}
          </text>
          {value ? (
            <text className={`ov-map-value${/\d/.test(value) ? "" : " is-text"}`} textAnchor="middle" y={16}>
              {value.length > 16 ? `${value.slice(0, 15)}…` : value}
            </text>
          ) : null}
          {status ? (
            <g className="ov-map-mark" transform={`translate(0 ${markY})`}>
              <path transform="translate(-44 -9) scale(1.5)" d={DATA_STATUS_MARK_PATH[status]} />
              <text x={-20} y={8} className="ov-map-word">
                {DATA_STATUS_WORD[status]}
              </text>
            </g>
          ) : null}
        </>
      )}
    </g>
  );
}

/** The canvas in miniature: brand hub, main bubbles and their spokes. Click a bubble to open it. */
export function OverviewMiniMap({ spec, onOpen }: { spec: CanvasSpec; onOpen: Open }) {
  const nodes = miniMapNodes(spec);
  if (nodes.length < 2) return null;
  const edges = miniMapEdges(spec, nodes);
  const minX = Math.min(...nodes.map((n) => n.x - n.r * SHRINK)) - PAD;
  const maxX = Math.max(...nodes.map((n) => n.x + n.r * SHRINK)) + PAD;
  const minY = Math.min(...nodes.map((n) => n.y - n.r * SHRINK)) - PAD;
  const maxY = Math.max(...nodes.map((n) => n.y + n.r * SHRINK)) + PAD;
  return (
    <svg
      className="ov-map"
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      role="group"
      aria-label="Map of the Dashboard: the brand hub and its main areas"
    >
      {edges.map((edge, i) => (
        <line key={i} className="ov-map-edge" x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} />
      ))}
      {nodes.map((node) => (
        <MapNode key={node.id} node={node} onOpen={onOpen} />
      ))}
    </svg>
  );
}
