import { NextResponse } from "next/server";
import { listSmartleadCampaigns } from "@/lib/smartlead";
import { countSmartleadPending } from "@/lib/smartlead-sync";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  const [result, pendingLeads] = await Promise.all([
    listSmartleadCampaigns(),
    countSmartleadPending(workspaceId),
  ]);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, pendingLeads },
      { status: result.status, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  return NextResponse.json(
    { campaigns: result.campaigns, pendingLeads },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
