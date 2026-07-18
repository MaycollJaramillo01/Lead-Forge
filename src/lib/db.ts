import { neon } from "@neondatabase/serverless";

let sqlClient: ReturnType<typeof neon> | null = null;

/** Lazily initialize the one database stack used by routes and background jobs. */
export function getSql(): ReturnType<typeof neon> {
  if (sqlClient) return sqlClient;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured");
  sqlClient = neon(connectionString);
  return sqlClient;
}
