import { SITES_TO_REVIEW_PATH } from "@/lib/ai-search/site-review";

/** The staff check route (same session check as the staff pages). Shared by every staff menu link. */
export const STAFF_CHECK_PATH = `${SITES_TO_REVIEW_PATH}/staff`;

type StaffCheckDeps = {
  /** Who is signed in right now. Null means no session; a throw means unknown. */
  currentUserId: () => Promise<string | null>;
  /** Asks the server. Any failure reads as not staff. */
  fetchStaff: () => Promise<boolean>;
};

/**
 * Builds a staff check whose answer belongs to the signed-in session: it is remembered for one
 * user id only, so a different user (or a sign-out) always gets a fresh answer from the server.
 */
export function createStaffCheck({ currentUserId, fetchStaff }: StaffCheckDeps) {
  let cached: { key: string; answer: Promise<boolean> } | null = null;
  const listeners = new Set<() => void>();

  async function isStaffViewer(): Promise<boolean> {
    let key: string;
    try {
      key = (await currentUserId()) ?? "signed-out";
    } catch {
      cached = null; // who is signed in is unknown, so remember nothing
      return fetchStaff().catch(() => false);
    }
    if (cached?.key !== key) {
      const entry = {
        key,
        answer: fetchStaff().catch(() => {
          if (cached === entry) cached = null; // a failed ask is not remembered
          return false;
        }),
      };
      cached = entry;
    }
    return cached.answer;
  }

  /** Forgets the answer and tells every mounted consumer to ask again (sign-in, sign-out, session change). */
  function resetStaffViewer() {
    cached = null;
    listeners.forEach((listener) => listener());
  }

  function subscribeStaffViewer(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { isStaffViewer, resetStaffViewer, subscribeStaffViewer };
}

async function browserUserId(): Promise<string | null> {
  const { getSessionSupabase } = await import("@/lib/supabase/session-client");
  const { data } = await getSessionSupabase().auth.getSession();
  return data.session?.user?.id ?? null;
}

async function fetchStaffFromServer(): Promise<boolean> {
  const response = await fetch(STAFF_CHECK_PATH, { cache: "no-store" });
  if (!response.ok) throw new Error(`Staff check returned ${response.status}`);
  const body = (await response.json()) as { staff?: unknown } | null;
  return body?.staff === true;
}

const shared = createStaffCheck({ currentUserId: browserUserId, fetchStaff: fetchStaffFromServer });

/**
 * Asks the server whether the signed-in user is IntoFocus staff (the same session check the staff
 * pages make). The answer is kept per signed-in user, never for the page. Any failure reads as not
 * staff. This only hides links; the pages and their saves each check staff again on the server.
 */
export const isStaffViewer = shared.isStaffViewer;
export const resetStaffViewer = shared.resetStaffViewer;
export const subscribeStaffViewer = shared.subscribeStaffViewer;
