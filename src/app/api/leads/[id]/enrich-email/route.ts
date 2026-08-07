import { NextResponse } from "next/server";
import { discoverPublicEmail } from "@/lib/contact/email";
import { getSql } from "@/lib/db";
import { verifyEmailMinimum } from "@/lib/contact/email-verification";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  const { id } = await params;
  // leads.id es bigint: un id no numérico llegaba a Postgres y devolvía 500.
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "invalid lead id" }, { status: 400 });
  }
  const sql = getSql();
  const rows = await sql`
    SELECT id, name, website
    FROM leads
    WHERE id = ${id} AND workspace_id = ${workspaceId}
    LIMIT 1
  `;
  const [lead] = rows as Array<Record<string, unknown>>;
  if (!lead) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!lead.website) {
    return NextResponse.json(
      { error: "Este lead no tiene sitio web público para analizar." },
      { status: 422 },
    );
  }

  const result = await discoverPublicEmail(String(lead.website));
  let persisted = false;
  let verificationStatus: "mx_valid" | "invalid" | "unknown" | null = null;
  if (result.email) {
    const verification = await verifyEmailMinimum(result.email);
    verificationStatus = verification.status;
    // `unknown` = el resolver DNS falló por algo pasajero. El email encontrado
    // en el sitio se guarda igual, pero sin verificar y en cola de reintento:
    // marcarlo 'invalid' por un problema nuestro lo sacaba de toda campaña.
    const unresolved = verification.status === "unknown";
    try {
      await sql`
        UPDATE leads
        SET email = ${verification.email},
            email_source_url = ${result.sourceUrl},
            email_verification_status = ${unresolved ? "unverified" : verification.status},
            email_verification_source = ${unresolved ? null : "public_website+dns_mx"},
            email_enrichment_status = ${
              unresolved ? "retryable" : verification.status === "invalid" ? "invalid" : "completed"
            },
            email_enrichment_error = ${verification.reason},
            updated_at = NOW()
        WHERE id = ${id} AND workspace_id = ${workspaceId}
      `;
      persisted = verification.status === "mx_valid";
    } catch (error) {
      console.error("[email-enrichment] could not persist public email", error);
    }
  } else {
    await sql`
      UPDATE leads
      SET email_enrichment_status = 'not_found',
          email_enrichment_error = 'public_website_no_email',
          updated_at = NOW()
      WHERE id = ${id} AND workspace_id = ${workspaceId}
    `;
  }

  return NextResponse.json(
    {
      email: result.email,
      sourceUrl: result.sourceUrl,
      candidates: result.candidates,
      pagesScanned: result.pagesScanned.length,
      persisted,
      verificationStatus,
      notice: result.email
        ? "Correo publicado por el negocio; confirma el contexto antes de contactar."
        : "No se encontró un correo publicado en las páginas revisadas.",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
