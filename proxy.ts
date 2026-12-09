import { type NextRequest } from "next/server";
import { DATA_PARAM, DATA_SOURCE_COOKIE, parseDataSource } from "@/lib/client/data-source-param";
import { updateSession } from "@/lib/supabase/proxy";

/** Days a staff ?data= choice is kept (core migration Phase 6). */
const DATA_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function proxy(request: NextRequest) {
  // ?data=core or ?data=legacy keeps a staff comparison choice in a cookie. The server ignores the
  // cookie for anyone who is not staff (lib/client/data-source.ts). Set on the request too, so the
  // page in this same request already reads it.
  const source = parseDataSource(request.nextUrl.searchParams.get(DATA_PARAM));
  if (source) request.cookies.set(DATA_SOURCE_COOKIE, source);
  const response = await updateSession(request);
  if (source) {
    response.cookies.set(DATA_SOURCE_COOKIE, source, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      maxAge: DATA_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
