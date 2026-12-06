import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * service_role client: bypasses RLS entirely. Only for server-only code that
 * must act across all users (cron detection, admin-confirmed actions) —
 * never expose this to a request made directly by an end user without an
 * allowlist/secret check first.
 */
export function createServiceRoleClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}
