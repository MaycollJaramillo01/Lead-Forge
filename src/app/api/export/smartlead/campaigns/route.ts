import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { listSmartleadCampaigns } from "@/lib/smartlead";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const result = await listSmartleadCampaigns();
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  return NextResponse.json(
    { campaigns: result.campaigns },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
