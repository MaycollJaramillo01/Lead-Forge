import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { discoverPublicEmail } from "@/lib/contact/email";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const sql = getSql();
  const rows = await sql`
    SELECT id, name, website
    FROM leads
    WHERE id = ${id}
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
  if (result.email) {
    try {
      await sql`
        UPDATE leads
        SET email = ${result.email}, email_source_url = ${result.sourceUrl}, updated_at = NOW()
        WHERE id = ${id}
      `;
      persisted = true;
    } catch (error) {
      console.error("[email-enrichment] could not persist public email", error);
    }
  }

  return NextResponse.json(
    {
      email: result.email,
      sourceUrl: result.sourceUrl,
      candidates: result.candidates,
      pagesScanned: result.pagesScanned.length,
      persisted,
      notice: result.email
        ? "Correo publicado por el negocio; confirma el contexto antes de contactar."
        : "No se encontró un correo publicado en las páginas revisadas.",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
