import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/log-error";

/**
 * Receives client-side crash reports from global-error.tsx. No auth
 * required (a crashed session may have no valid cookies) but the payload is
 * capped and truncated in logServerError, and this never echoes anything
 * back beyond ok/error.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.message !== "string") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  await logServerError({
    source: "client",
    message: body.message,
    stack: typeof body.stack === "string" ? body.stack : null,
    path: typeof body.path === "string" ? body.path : null,
    userId: user?.id ?? null,
  });

  return NextResponse.json({ ok: true });
}
