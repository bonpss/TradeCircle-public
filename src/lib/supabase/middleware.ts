import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

// Reachable only without a session: a signed-in user is sent on to /home
// (or to the validated `?next=` target on /auth/login).
const PUBLIC_PATHS = ["/auth/login", "/auth/signup", "/auth/forgot-password"];

// Reachable with OR without a session, never redirected here:
//  - /auth/callback exchanges a PKCE code (signup confirmation, password
//    recovery) — it must run even if an older session cookie is present.
//  - /auth/reset-password needs the session the callback just created, and
//    renders its own "lien expiré" message when there is none.
const SESSION_AGNOSTIC_PATHS = ["/auth/callback", "/auth/reset-password"];

function matchesPath(pathname: string, paths: string[]) {
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (matchesPath(pathname, SESSION_AGNOSTIC_PATHS)) {
    return supabaseResponse;
  }

  const isPublicPath = matchesPath(pathname, PUBLIC_PATHS);

  if (!user && !isPublicPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    url.search = "";
    // Keep the requested page (e.g. a /avis/<id> link sent by a friend) so
    // the login page can bring the user back to it after signing in.
    const next = getSafeRedirectPath(`${pathname}${search}`, { fallback: "" });
    if (next && next !== "/" && next !== "/home" && !next.startsWith("/api/")) {
      url.searchParams.set("next", next);
    }
    return NextResponse.redirect(url);
  }

  if (user && isPublicPath) {
    const url = request.nextUrl.clone();
    const target = new URL(
      pathname === "/auth/login"
        ? getSafeRedirectPath(request.nextUrl.searchParams.get("next"))
        : "/home",
      request.nextUrl.origin,
    );
    url.pathname = target.pathname;
    url.search = target.search;
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
