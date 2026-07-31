import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { functions } from "@/lib/inngest/functions";
import { getInngestServeHost } from "@/lib/inngest/serve-host";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions,
  serveHost: getInngestServeHost(),
});
