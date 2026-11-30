/**
 * Read-only selectors for the Combo "This week" overview. Everything here picks from the same
 * CanvasSpec the map renders; nothing reads data of its own.
 */
import type { CanvasMinimalMetric, CanvasSpecWithViews } from "@/lib/canvas-sdk/minimal-view-types";
import type { CanvasEdge, CanvasNode, CanvasSpec, CanvasTicker, NodeStatus } from "@/lib/canvas-sdk/types";
import { dataStatusFromNode, type DataStatus } from "@/lib/canvas-sdk/data-status";

/** Main bubbles that carry a scored figure, in reading order (left column, then right). */
export const KPI_BUBBLES = ["spoke-retail", "spoke-aeo", "spoke-specs", "spoke-competitors"] as const;

/** The Action Items bubble carries the Phase 1 dollar figure; Roadmap carries no figure. */
export const MONEY_BUBBLE = "spoke-fixes";

/** Hub scores shown under the headline, when the spec carries them (Minimal view metrics). */
export const SCORE_METRICS = ["summary-ai-consensus", "summary-ai-foundation", "summary-ai-commerce"] as const;

/** Analyst estimates the money card reads, in order. */
export const ESTIMATE_METRICS = ["spoke-fixes", "enterprise-potential"] as const;

export function nodeById(spec: CanvasSpec, id: string): CanvasNode | undefined {
  return spec.nodes?.find((node) => node.id === id);
}

export function minimalMetrics(spec: CanvasSpec): Map<string, CanvasMinimalMetric> {
  const metrics = (spec as CanvasSpecWithViews).minimalView?.metrics ?? [];
  return new Map(metrics.map((metric) => [metric.id, metric]));
}

/** A status color only when the figure is a reading (not Loading, not Not available*). */
export function figureStatus(status: NodeStatus | undefined, value: string | undefined): DataStatus | null {
  if (!value || !/\d/.test(value)) return null;
  return dataStatusFromNode(status);
}

/** Why a figure carries its asterisk or reads Not available*, for its tooltip. */
export function figureNote(node: CanvasNode): string | null {
  return node.partialTip?.trim() || node.tooltip?.desc?.trim() || null;
}

/** Hub and main bubbles only: the mini map leaves the satellites to the full map. */
export function miniMapNodes(spec: CanvasSpec): CanvasNode[] {
  return (spec.nodes ?? []).filter((node) => node.variant === "hub" || node.id.startsWith("spoke-"));
}

/** Edges whose two ends both sit on a node the mini map draws. */
export function miniMapEdges(spec: CanvasSpec, nodes: CanvasNode[]): CanvasEdge[] {
  const at = (x: number, y: number) => nodes.some((node) => Math.abs(node.x - x) < 1 && Math.abs(node.y - y) < 1);
  return (spec.edges ?? []).filter((edge) => at(edge.x1, edge.y1) && at(edge.x2, edge.y2));
}

/** A ticker whose text is already the headline is not repeated in the "what changed" strip. */
export function tickersBesides(spec: CanvasSpec, headline: string | undefined): CanvasTicker[] {
  return (spec.tickers ?? []).filter(
    (ticker) => !(typeof ticker.label === "string" && headline && headline.includes(ticker.label.trim())),
  );
}

/** Spoke display name: its nav label, else its title, else the id. */
export function spokeName(spec: CanvasSpec, spokeId: string | undefined): string {
  if (!spokeId) return "";
  const spoke = spec.spokes[spokeId];
  return spoke?.navLabel ?? spoke?.title ?? spokeId;
}
