import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getReceivedAdviceRequests } from "@/lib/data";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("contact_signals")
    .select("id,ticker,signal,created_at,read_at,actor:profiles!contact_signals_actor_id_fkey(username)")
    .order("created_at", { ascending: false })
    .limit(50);

  const adviceRequests = await getReceivedAdviceRequests(user.id);
  const pendingAdvice = adviceRequests.filter((r) => r.status === "pending");

  let pendingSplits = 0;
  if (isAdminEmail(user.email)) {
    const admin = createServiceRoleClient();
    const { count } = await admin
      .from("corporate_actions")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    pendingSplits = count ?? 0;
  }

  return NextResponse.json({ items: data ?? [], pendingSplits, pendingAdvice });
}
