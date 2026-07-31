import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { functions } from "@/lib/inngest/functions";

// Vercel's per-deployment URLs (e.g. lead-forge-<hash>-<team>.vercel.app) sit
// behind Deployment Protection, so Inngest Cloud can't reach them to sync or
// invoke functions. Pin registration to the stable production domain via
// Vercel's auto-injected VERCEL_PROJECT_PRODUCTION_URL, or every sync ends up
// "unattached" and events queue with nothing to run them.
const serveHost =
  process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions,
  serveHost,
});
