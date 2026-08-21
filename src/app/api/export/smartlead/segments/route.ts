import { NextResponse } from "next/server";
import { listSegments } from "@/lib/smartlead-segments";
import { countSmartleadPending } from "@/lib/smartlead-sync";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Misma barra que /campaigns: listar segmentos no es acción privilegiada;
  // el POST de sync sigue siendo admin-only.
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  const segments = listSegments();
  const withCounts = await Promise.all(
    segments.map(async (segment) => ({
      id: segment.id,
      label: segment.label,
      language: segment.language,
      expectedCampaignName: segment.expectedCampaignName,
      painPatterns: segment.painPatterns,
      pendingCount: await countSmartleadPending(workspaceId, segment.id),
    })),
  );

  return NextResponse.json(
    { segments: withCounts },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
