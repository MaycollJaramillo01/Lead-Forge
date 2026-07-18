import { getSql } from "@/lib/db";
import { inngest } from "@/lib/inngest/client";

export type ScrapeProvider = "overpass" | "latino_construction";

export interface ScrapeTaskPayload {
  provider: ScrapeProvider;
  industry: string;
  city?: string;
  state?: string;
  zip?: string;
  radiusKm?: number;
  centerLat?: number;
  centerLon?: number;
}

export function taskLocation(input: ScrapeTaskPayload): string {
  return [input.city, input.state, input.zip].filter(Boolean).join(", ") || "US";
}

export async function enqueueScrapeTask(input: ScrapeTaskPayload): Promise<string> {
  const sql = getSql();
  const location = taskLocation(input);
  const keyword = input.provider === "latino_construction"
    ? "construction · mercado latino prioritario"
    : input.industry;
  const rows = await sql`
    INSERT INTO scrape_tasks (
      keyword, location, provider, status, sources, request_payload
    ) VALUES (
      ${keyword}, ${location}, ${input.provider}, 'queued',
      ARRAY['openstreetmap', 'geoapify'], ${JSON.stringify(input)}::jsonb
    )
    RETURNING id
  `;
  const [task] = rows as Array<Record<string, unknown>>;
  const taskId = String(task.id);

  try {
    await inngest.send({
      name: "scrape/task.requested",
      data: { taskId },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await sql`
      UPDATE scrape_tasks
      SET status = 'error', review_reason = ${`No se pudo encolar: ${message}`}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    throw error;
  }

  return taskId;
}
