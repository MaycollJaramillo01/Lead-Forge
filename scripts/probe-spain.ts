import { getSql } from "../src/lib/db";

// Solo lectura: avance de la captura en España para la subcuenta indicada.
const sql = getSql();
const slug = process.argv[2] ?? "mao-agency";

console.table(await sql`
  SELECT t.keyword, t.location, t.status, t.leads_count, t.review_reason,
         to_char(t.created_at, 'HH24:MI:SS') AS creada
  FROM scrape_tasks t
  JOIN workspaces w ON w.id = t.workspace_id
  WHERE w.slug = ${slug}
  ORDER BY t.created_at DESC
  LIMIT 25
`);

console.table(await sql`
  SELECT l.keyword AS nicho, COUNT(*)::int AS leads,
    COUNT(*) FILTER (WHERE NULLIF(TRIM(l.website), '') IS NULL)::int AS sin_web,
    COUNT(*) FILTER (WHERE NULLIF(TRIM(l.phone), '') IS NOT NULL)::int AS con_tel,
    ROUND(AVG(l.opportunity_score))::int AS score_medio
  FROM leads l
  JOIN workspaces w ON w.id = l.workspace_id
  WHERE w.slug = ${slug} AND l.country = 'ES'
  GROUP BY l.keyword
  ORDER BY leads DESC
`);
