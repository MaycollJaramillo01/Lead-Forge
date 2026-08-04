import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// ponytail: pin the generics — bare ReturnType<typeof neon> resolves to the
// union of all array/full-result modes, so callers can't index rows.
type Sql = NeonQueryFunction<false, false>;

let sqlClient: Sql | null = null;

/** Lazily initialize the one database stack used by routes and background jobs. */
export function getSql(): Sql {
  if (sqlClient) return sqlClient;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured");
  sqlClient = neon(connectionString);
  return sqlClient;
}
