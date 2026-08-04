import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

const res = await db`
  SELECT country, COUNT(*)::int AS total,
    COUNT(*) FILTER (WHERE website IS NOT NULL)::int AS with_website,
    COUNT(*) FILTER (WHERE website IS NOT NULL AND email IS NULL)::int AS website_no_email,
    COUNT(*) FILTER (WHERE website IS NOT NULL AND email IS NULL AND email_enrichment_status NOT IN ('processing','completed','invalid'))::int AS eligible
  FROM leads WHERE is_active IS DISTINCT FROM FALSE
  GROUP BY country ORDER BY total DESC
`;
console.table(res);