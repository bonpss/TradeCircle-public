import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

// Handles the Supabase email redirects (PKCE flow: the link Supabase sends
// contains a `code` query param). We exchange it for a session, then send
// the user to the validated `next` param, defaulting to /home.
//  - Signup confirmation: no `next` -> /home, where the (app) layout's
//    first-login gate redirects new members (no onboarding flag, no
//    position) to /onboarding, whose "Membres en commun" step resolves the
//    inviter server-side (invite_redemptions, written by handle_new_user
//    from the invite token).
//  - Password recovery (/auth/forgot-password): `next=/auth/reset-password`,
//    the only /auth path accepted as a destination here.
const RESET_PASSWORD_PATH = "/auth/reset-password";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = getSafeRedirectPath(searchParams.get("next"), {
    allowedAuthPaths: [RESET_PASSWORD_PATH],
  });

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // An expired / already used recovery link lands on the reset page, which
  // shows "lien expiré" with a link to ask for a new one.
  if (next === RESET_PASSWORD_PATH) {
    return NextResponse.redirect(`${origin}${RESET_PASSWORD_PATH}`);
  }

  return NextResponse.redirect(`${origin}/auth/login`);
}
