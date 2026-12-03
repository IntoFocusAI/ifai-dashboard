"use client";

import { useEffect, useState } from "react";
import { isStaffViewer, resetStaffViewer, subscribeStaffViewer } from "@/components/staff/staff-check";

/**
 * Whether the signed-in user is IntoFocus staff. Re-asks on every auth state change and when the
 * tab regains focus, so a sign-out and a different sign-in in the same tab never keep a stale answer.
 */
export function useStaffViewer(enabled = true): boolean {
  const [staff, setStaff] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const ask = () => {
      void isStaffViewer().then((value) => {
        if (live) setStaff(value);
      });
    };
    ask();
    const unsubscribe = subscribeStaffViewer(() => {
      setStaff(false);
      ask();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") ask();
    };
    document.addEventListener("visibilitychange", onVisible);
    let authSub: { unsubscribe: () => void } | null = null;
    void import("@/lib/supabase/session-client")
      .then(({ getSessionSupabase }) => {
        if (!live) return;
        const { data } = getSessionSupabase().auth.onAuthStateChange((event) => {
          if (event !== "INITIAL_SESSION") resetStaffViewer();
        });
        authSub = data.subscription;
      })
      .catch(() => {});
    return () => {
      live = false;
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      authSub?.unsubscribe();
    };
  }, [enabled]);

  return enabled && staff;
}
