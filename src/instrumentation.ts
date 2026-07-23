// Next.js runs register() once when the server process starts. We validate the
// environment here so a misconfigured deploy fails immediately with a clear
// message instead of throwing deep inside a request handler.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateEnv } = await import("@/lib/env");
    validateEnv();
  }
}
