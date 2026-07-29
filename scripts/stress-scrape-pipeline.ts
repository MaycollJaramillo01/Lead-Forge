import "dotenv/config";

interface StressResult {
  index: number;
  taskId: string;
  elapsedMs: number;
  status: "completed" | "error";
  leads: number;
  error?: string;
}

async function main() {
  process.env.LEAD_AUDIT_LIMIT = "0";
  process.env.GEOAPIFY_API_KEY = "";

  const [{ getSql }, { executeScrapeTask }, { autoSelectMarkets }, { INDUSTRIES }] =
    await Promise.all([
      import("../src/lib/db"),
      import("../src/lib/tasks/runner"),
      import("../src/lib/markets/dailyNiche"),
      import("../src/lib/industry/map"),
    ]);

  const sql = getSql();
  const concurrency = Math.max(1, Math.min(6, Number(process.env.STRESS_CONCURRENCY ?? "6")));
  const requested = Math.max(100, Math.min(300, Number(process.env.STRESS_TASK_COUNT ?? "100")));
  const batchId = crypto.randomUUID();
  const markets = [
    ...autoSelectMarkets("US", new Date("2026-07-28T00:00:00Z"), 5),
    ...autoSelectMarkets("GB", new Date("2026-07-28T00:00:00Z"), 5),
  ];
  const inputs = Array.from({ length: requested }, (_, index) => {
    const industry = INDUSTRIES[index % INDUSTRIES.length];
    const marketIndex = Math.floor(index / INDUSTRIES.length) % markets.length;
    const market = markets[marketIndex];
    return {
      provider: "overpass" as const,
      industry: industry.slug,
      country: marketIndex < 5 ? "US" as const : "GB" as const,
      city: market.city,
      state: market.state,
      requirePhone: true,
      stressBatchId: batchId,
    };
  });

  const taskIds: string[] = [];
  for (const input of inputs) {
    const rows = await sql`
      INSERT INTO scrape_tasks (
        keyword, location, provider, status, sources, request_payload,
        last_enqueued_at
      ) VALUES (
        ${`${input.industry} · stress ${batchId.slice(0, 8)}`},
        ${`${input.city}, ${input.state}`},
        'overpass',
        'queued',
        ARRAY['openstreetmap'],
        ${JSON.stringify(input)}::jsonb,
        NOW()
      )
      RETURNING id::text AS id
    `;
    taskIds.push(String((rows as Array<Record<string, unknown>>)[0].id));
  }

  const startedAt = Date.now();
  let cursor = 0;
  const results: StressResult[] = [];
  async function worker() {
    while (cursor < taskIds.length) {
      const index = cursor++;
      const taskId = taskIds[index];
      const taskStartedAt = Date.now();
      try {
        const result = await executeScrapeTask(taskId);
        results.push({
          index,
          taskId,
          elapsedMs: Date.now() - taskStartedAt,
          status: "completed",
          leads: result.leadsCount,
        });
      } catch (error) {
        results.push({
          index,
          taskId,
          elapsedMs: Date.now() - taskStartedAt,
          status: "error",
          leads: 0,
          error: error instanceof Error ? error.message.slice(0, 240) : String(error),
        });
      }
      if (results.length % 10 === 0) {
        console.log(JSON.stringify({
          progress: results.length,
          requested,
          errors: results.filter((result) => result.status === "error").length,
          elapsedMs: Date.now() - startedAt,
        }));
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  results.sort((a, b) => a.index - b.index);
  const midpoint = Math.floor(results.length / 2);
  const first = results.slice(0, midpoint);
  const second = results.slice(midpoint);
  const summarize = (items: StressResult[]) => ({
    tasks: items.length,
    completed: items.filter((result) => result.status === "completed").length,
    errors: items.filter((result) => result.status === "error").length,
    failureRate: items.length
      ? items.filter((result) => result.status === "error").length / items.length
      : 0,
    averageMs: items.length
      ? Math.round(items.reduce((sum, result) => sum + result.elapsedMs, 0) / items.length)
      : 0,
  });
  const overpassErrors = await sql`
    SELECT http_status, COUNT(*)::int AS count
    FROM api_usage_logs
    WHERE provider = 'openstreetmap'
      AND created_at >= ${new Date(startedAt)}
    GROUP BY http_status
    ORDER BY count DESC
  `;

  console.log(JSON.stringify({
    batchId,
    requested,
    concurrency,
    elapsedMs: Date.now() - startedAt,
    overall: summarize(results),
    firstHalf: summarize(first),
    secondHalf: summarize(second),
    overpassFailedEndpointAttempts: overpassErrors,
    errors: results.filter((result) => result.status === "error").slice(0, 20),
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
