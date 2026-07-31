/**
 * Keep production function registrations on the stable project domain instead
 * of Vercel's deployment-specific URL, which may be protected from Inngest.
 */
export function getInngestServeHost(): string | undefined {
  if (process.env.VERCEL_ENV !== "production") return undefined;

  const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return productionDomain ? `https://${productionDomain}` : undefined;
}
