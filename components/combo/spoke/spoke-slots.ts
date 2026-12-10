import type { CanvasSpec } from "@/lib/canvas-sdk/types";

/** Same key the canvas uses, so stars and collapsed explainers carry over between layouts. */
export function panelStorageKey(spec: CanvasSpec): string {
  return `${spec.commandCenter?.storageKey ?? "ifai"}:panel`;
}
