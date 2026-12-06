import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPrice } from "@/lib/prices";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticker: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { ticker } = await params;
  const quote = await getPrice(ticker);

  if (!quote) {
    return NextResponse.json(
      { error: `Unknown ticker "${ticker}"` },
      { status: 404 },
    );
  }

  return NextResponse.json(quote);
}
