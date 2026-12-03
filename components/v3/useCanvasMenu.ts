"use client";

import { useEffect, useMemo, useState } from "react";
import type { CanvasUserMenu } from "@/lib/canvas-sdk/types";
import { createClient } from "@/lib/supabase/client";

/**
 * The signed-in menu for a dashboard layout. The server session supplies it; the Playwright run
 * has none, so it falls back to the browser session's email.
 */
export function useCanvasMenu(userMenu: CanvasUserMenu | null, viewerId?: string) {
  const [browserEmail, setBrowserEmail] = useState<string | null>(null);

  useEffect(() => {
    if (userMenu) return;
    let cancelled = false;
    void createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled) setBrowserEmail(data.session?.user?.email ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [userMenu]);

  const menu = useMemo(
    () => userMenu ?? (browserEmail ? { email: browserEmail } : undefined),
    [browserEmail, userMenu],
  );
  return { menu, viewer: viewerId ?? browserEmail ?? undefined };
}
