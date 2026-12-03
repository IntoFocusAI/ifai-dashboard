"use client";

import type { ReactNode } from "react";
import { ThemedMain } from "@/components/theme/ThemedMain";

/** The page follows the viewer's remembered theme, the same one the dashboard uses. */
export function SecurityThemeRoot({ children }: { children: ReactNode }) {
  return (
    <ThemedMain className="security-page profile-modal-theme-canvas" lightClass="is-light">
      {children}
    </ThemedMain>
  );
}
