import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";

/**
 * Empuja los leads más calientes al marcador (Call-tracker).
 *
 * Reutiliza el mismo criterio y el mismo mecanismo de reserva que la
 * exportación `format=call`: teléfono en E.164, `dnc_status = 'clear'`,
 * `outreach_status = 'not_contacted'`, y `outreach_batch_id` +
 * `outreach_reserved_at` para que dos ejecuciones simultáneas no entreguen el
 * mismo lead dos veces. La reserva caduca sola, así que un envío que falle a
 * mitad devuelve los leads al pool en lugar de perderlos.
 */

/** Igual que la exportación: una reserva sin usar vuelve al pool a las 48 h. */
const RESERVATION_TTL_HOURS = 48;

/**
 * E.164 con clase de carácter en vez de `\+`.
 *
 * La barra invertida no sobrevive el viaje: en un template literal `\\+` se
 * convierte en `\+`, y el servidor acaba compilando `^+`, que es un cuantificador
 * sin operando y aborta la consulta entera. `[+]` no necesita escaparse y dice
 * exactamente lo mismo.
 */
const E164_PATTERN = "^[+][1-9][0-9]{7,14}$";

/**
 * El único workspace que puede alimentar el marcador.
 *
 * `Cluster` y `MAO AGENCY` son empresas clientes que PAGAN por estos leads:
 * marcarlos sería llamar en frío al material que les vendemos. Por eso el
 * workspace no llega nunca por parámetro — se fija aquí y se valida contra la
 * base, y ante cualquier duda no se entrega nada.
 */
export const DIALER_WORKSPACE_SLUG = "fds-uk";

export interface QueuedLead {
  externalId: string;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  phone: string;
  email: string | null;
  timezone: string | null;
  notes: string | null;
  score: number;
}

export interface ReserveResult {
  batchId: string;
  workspaceId: string;
  leads: QueuedLead[];
}

function splitName(full: string | null): { first: string | null; last: string | null } {
  const parts = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: null, last: null };
  return { first: parts[0], last: parts.slice(1).join(" ") || null };
}

/**
 * Reserva hasta `limit` leads calientes y los devuelve listos para el marcador.
 *
 * `dryRun` hace la selección sin escribir la reserva, para poder mirar qué
 * saldría antes de mover nada.
 */
export async function reserveHotLeadsForDialer(input: {
  limit: number;
  dryRun?: boolean;
}): Promise<ReserveResult> {
  const sql = getSql();
  const batchId = randomUUID();

  const [workspace] = await sql`
    select id from workspaces where slug = ${DIALER_WORKSPACE_SLUG} limit 1
  `;

  // Fallar cerrado: sin workspace identificado no se entrega ningún lead, en
  // vez de caer a "todos los workspaces" y filtrar leads de un cliente.
  if (!workspace) {
    throw new Error(
      `No existe el workspace '${DIALER_WORKSPACE_SLUG}'; no se entregan leads`
    );
  }

  const workspaceId = workspace.id as string;

  // Devuelve al pool las reservas que nadie llegó a usar.
  await sql`
    UPDATE leads
       SET outreach_batch_id = NULL,
           outreach_reserved_at = NULL
     WHERE workspace_id = ${workspaceId}
       AND outreach_status = 'not_contacted'
       AND outreach_reserved_at IS NOT NULL
       AND outreach_reserved_at < NOW() - make_interval(hours => ${RESERVATION_TTL_HOURS})
  `;

  const rows = await sql`
    SELECT id, name, phone_e164, email, owner_name, owner_email,
           phone_timezone, city, region, country, recommended_service,
           opportunity_score, pain_score
      FROM leads
     WHERE workspace_id = ${workspaceId}
       AND opportunity_band = 'hot'
       AND outreach_status = 'not_contacted'
       AND dnc_status = 'clear'
       AND outreach_batch_id IS NULL
       AND phone_e164 ~ ${E164_PATTERN}
     ORDER BY opportunity_score DESC, pain_score DESC, created_at ASC
     LIMIT ${input.limit}
  `;

  if (!input.dryRun && rows.length > 0) {
    // Reservado sólo si sigue libre: dos ejecuciones a la vez no pueden
    // llevarse el mismo lead.
    await sql`
      UPDATE leads
         SET outreach_batch_id = ${batchId},
             outreach_reserved_at = NOW(),
             outreach_channel = 'call'
       WHERE id = ANY(${rows.map((row) => row.id)}::bigint[])
         AND outreach_batch_id IS NULL
    `;
  }

  return {
    batchId,
    workspaceId,
    leads: rows.map((row) => {
      const owner = splitName(row.owner_name as string | null);
      const business = String(row.name ?? "");

      return {
        externalId: String(row.id),
        // El nombre del dueño si lo tenemos; si no, el agente saluda al negocio.
        firstName: owner.first ?? business ?? null,
        lastName: owner.last,
        companyName: business || null,
        phone: String(row.phone_e164),
        email: (row.owner_email as string | null) ?? (row.email as string | null),
        // Lo calcula LeadForge y es justo lo que el marcador necesita para no
        // llamar fuera del horario legal del destinatario.
        timezone: (row.phone_timezone as string | null) ?? null,
        notes: [row.recommended_service, row.city, row.region, row.country]
          .filter(Boolean)
          .join(" · ") || null,
        score: Number(row.opportunity_score ?? 0),
      };
    }),
  };
}

/** Marca como contactados los leads que el marcador aceptó. */
export async function markBatchAccepted(batchId: string): Promise<number> {
  const sql = getSql();

  const rows = await sql`
    UPDATE leads
       SET outreach_status = 'contacted',
           last_contacted_at = NOW()
     WHERE outreach_batch_id = ${batchId}
       AND outreach_status = 'not_contacted'
    RETURNING id
  `;

  return rows.length;
}

/** Libera un lote cuando el envío falló, para que vuelva a la cola ya. */
export async function releaseBatch(batchId: string): Promise<number> {
  const sql = getSql();

  const rows = await sql`
    UPDATE leads
       SET outreach_batch_id = NULL,
           outreach_reserved_at = NULL
     WHERE outreach_batch_id = ${batchId}
    RETURNING id
  `;

  return rows.length;
}
