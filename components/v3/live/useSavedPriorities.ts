"use client";

import { useEffect, useState } from "react";
import { activeClientKey } from "@/lib/client/active-client";
import { readSavedPriorities } from "@/lib/priorities/saved-read";
import { prioritiesStoreEnabled, type StoredPrioritiesRead } from "@/lib/priorities/store";

const OFF: StoredPrioritiesRead = { phase: "off" };
const LOADING: StoredPrioritiesRead = { phase: "loading" };

/** One read per client per page load, shared by Action Items, the Roadmap, the map and the deck. */
const reads = new Map<string, Promise<StoredPrioritiesRead>>();

function readOnce(clientKey: string): Promise<StoredPrioritiesRead> {
  const cached = reads.get(clientKey);
  if (cached) return cached;
  const read = readSavedPriorities(clientKey);
  reads.set(clientKey, read);
  return read;
}

/** The saved Priorities list for the client on screen (lib/priorities/store.ts); "off" until the flag is on. */
export function useSavedPriorities(): StoredPrioritiesRead {
  const enabled = prioritiesStoreEnabled();
  const clientKey = activeClientKey();
  const [state, setState] = useState<{ key: string; read: StoredPrioritiesRead } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void readOnce(clientKey).then((read) => {
      if (!cancelled) setState({ key: clientKey, read });
    });
    return () => {
      cancelled = true;
    };
  }, [clientKey, enabled]);
  if (!enabled) return OFF;
  return state?.key === clientKey ? state.read : LOADING;
}
