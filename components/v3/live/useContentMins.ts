"use client";

import { useEffect, useState, type RefObject } from "react";
import { measureColumnLineWants, measureColumnOneLineMins, measureColumnWordMins } from "@/lib/fender-canvas/table-column-measure";

export type ContentMins = {
  /** One-line floors for short cells (every column but the fill and wrapping columns). */
  line: Record<string, number>;
  /** Floors a too-wide row may wrap down to. */
  word: Record<string, number>;
  /** One-line widths of the fill and wrapping columns, so their shared room follows their content (X-08). */
  want: Record<string, number>;
};

const EMPTY: ContentMins = { line: {}, word: {}, want: {} };
const KINDS = ["line", "word", "want"] as const;

/**
 * Measures the drawn body rows of a ResizableTable, and again when they change. Skipped once a
 * person has dragged a column, since a saved width wins.
 */
export function useContentMins(
  tableRef: RefObject<HTMLTableElement | null>,
  { manual, fillId, signature, wrapIds, containerWidth }: {
    manual: boolean;
    fillId: string;
    signature: string;
    wrapIds: readonly string[];
    containerWidth: number;
  },
): ContentMins {
  const [mins, setMins] = useState<ContentMins>(EMPTY);
  const wrapSignature = wrapIds.join("|");

  useEffect(() => {
    if (manual) return;
    const table = tableRef.current;
    if (!table) return;
    const columnIds = signature.split("|").map((part) => part.split(":")[0]).filter(Boolean);
    const wraps = wrapSignature ? wrapSignature.split("|") : [];
    const skipIds = [fillId, ...wraps];
    const shared = new Set(wraps.length > 0 ? skipIds : []);
    const run = () => {
      const next: ContentMins = {
        line: measureColumnOneLineMins(table, columnIds, skipIds),
        word: measureColumnWordMins(table, columnIds),
        want: shared.size > 0 ? measureColumnLineWants(table, columnIds, columnIds.filter((id) => !shared.has(id))) : {},
      };
      setMins((current) => {
        const same = columnIds.every((id) => KINDS.every((k) => (current[k][id] ?? 0) === (next[k][id] ?? 0)));
        return same ? current : next;
      });
    };
    run();
    const body = table.tBodies[0];
    if (!body) return;
    const observer = new MutationObserver(run);
    observer.observe(body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [tableRef, manual, fillId, signature, wrapSignature, containerWidth]);

  return mins;
}
