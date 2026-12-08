"use client";

import type { ReactNode } from "react";
import { useEngineSwitchSlot } from "@/components/v3/live/ai-search/EngineGroupScope";

/**
 * X-36 round 3: the All / Without API / API only switch and the tab's hero card share one band, as on
 * Competitive Radar, so the heroes no longer sit under a row that holds only the switch. The band
 * claims the scope's switch; while the tab is loading or empty the scope draws the switch on its own
 * row again. When the hero card would be narrower than 420px, it wraps under the switch. The rule
 * lives in `.ai-engine-band` (lib/canvas-sdk/canvas-sdk.css), the same for every client.
 */
export function EngineSwitchBand({ children }: { children: ReactNode }) {
  const engineSwitch = useEngineSwitchSlot();
  return (
    <div className="ai-engine-band" data-ai-engine-band="">
      {engineSwitch}
      <div className="ai-engine-band-main">{children}</div>
    </div>
  );
}
