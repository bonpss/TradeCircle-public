import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isAdminEmail(user?.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const admin = createServiceRoleClient();
  const { error } = await admin.rpc("apply_stock_split", { p_corporate_action_id: id });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  // apply_stock_split() sets confirmed_at but can't know the caller (it runs under
  // service_role, not the admin's auth.uid()) — record attribution here instead.
  await admin.from("corporate_actions").update({ confirmed_by: user!.id }).eq("id", id);

  return NextResponse.json({ ok: true });
}
