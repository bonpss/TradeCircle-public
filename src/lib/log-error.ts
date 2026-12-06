import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * Best-effort prod error logger (error_logs, 0032). Never throws: a logging
 * failure must not mask or replace the original error. Caps message/stack
 * length so one pathological error can't bloat the table.
 */
export async function logServerError(params: {
  source: "server" | "client";
  message: string;
  stack?: string | null;
  path?: string | null;
  userId?: string | null;
}) {
  try {
    const admin = createServiceRoleClient();
    await admin.from("error_logs").insert({
      source: params.source,
      message: params.message.slice(0, 2000),
      stack: params.stack?.slice(0, 8000) ?? null,
      path: params.path ?? null,
      user_id: params.userId ?? null,
    });
  } catch {
    // Logging must never throw.
  }
}
