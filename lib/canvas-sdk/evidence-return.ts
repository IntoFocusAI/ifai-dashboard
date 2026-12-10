/* A way back from an evidence deep link (C-05, Brian Magazu 8 Dec 2026). A tab that opens another tab's
   rows (for example "Open the answer" into Run Details) records where it came from: the spoke and tab,
   the evidence focus that reselects its state, and an element to scroll back to. The target tab shows a
   "Back to ..." bar; the origin tab takes the restore once it has drawn. Any tab can use it: set the
   return in the link's click, mount EvidenceReturnBar on the target tab, call takeEvidenceRestore on
   the origin. Browser memory only; nothing is stored. */

import type { EvidenceFocus } from "@/lib/ai-search/evidence-focus";

export type EvidenceReturn = {
  spokeId: string;
  /** The tab label the panel opens by (data-ifai-tab). */
  tab: string;
  /** Words on the bar: "Head to head (Yamaha)". */
  label: string;
  /** Focus that reselects the origin's state on return (for example competitor:Yamaha), or null. */
  focus: EvidenceFocus | null;
  /** CSS selector of the element to scroll back to, or null. */
  anchor: string | null;
};

type Listener = () => void;
const listeners = new Set<Listener>();
let pending: EvidenceReturn | null = null;
let restoring: EvidenceReturn | null = null;

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeEvidenceReturn(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getEvidenceReturn(): EvidenceReturn | null {
  return pending;
}

/** Called in the deep link's click, before the panel switches tab. */
export function setEvidenceReturn(next: EvidenceReturn | null): void {
  pending = next;
  emit();
}

/** The bar's click: the return becomes a restore for the origin tab, and the bar goes away. */
export function startEvidenceReturn(): EvidenceReturn | null {
  const used = pending;
  restoring = used;
  pending = null;
  emit();
  return used;
}

/** The origin tab takes its restore once (scroll target), or null when it was not opened by a return. */
export function takeEvidenceRestore(spokeId: string, tab: string): EvidenceReturn | null {
  if (!restoring || restoring.spokeId !== spokeId || restoring.tab !== tab) return null;
  const used = restoring;
  restoring = null;
  return used;
}

/** Test hook. */
export function resetEvidenceReturn(): void {
  pending = null;
  restoring = null;
  listeners.clear();
}
