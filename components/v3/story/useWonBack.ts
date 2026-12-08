"use client";

import { useEffect, useState } from "react";
import { activeSetAsideClientKey } from "@/lib/set-aside/keys";
import { readWonBack } from "@/lib/story/ledger-read";
import type { WonBack } from "@/lib/story/won-back";

export type WonBackRead = "loading" | { error: string } | WonBack;

/** The active client's won back to date, read once per mount. */
export function useWonBack(): WonBackRead {
  const [read, setRead] = useState<WonBackRead>("loading");
  useEffect(() => {
    let cancelled = false;
    void readWonBack(activeSetAsideClientKey()).then((result) => {
      if (!cancelled) setRead(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return read;
}
