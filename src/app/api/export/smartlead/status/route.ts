import { NextResponse } from "next/server";
import { getSmartleadDashboard } from "@/lib/smartlead-runs";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireApprovedSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  try {
    const dashboard = await getSmartleadDashboard(workspaceId);
    return NextResponse.json(dashboard, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("[smartlead-status] Failed to load dashboard", error);
    return NextResponse.json(
      { error: "No se pudo cargar el estado de Smartlead." },
      { status: 500 },
    );
  }
}
