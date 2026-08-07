import type { NextConfig } from "next";

// Conservative, app-safe security headers. The CSP intentionally sets only the
// directives that cannot break a Next.js App Router app (no script/style-src),
// so clickjacking, MIME sniffing and mixed content are covered without risking
// broken inline styles. Tighten script-src with a nonce middleware later.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests" },
];

const nextConfig: NextConfig = {
  // El lint dejó de ignorarse: `npm run lint` pasa en limpio, así que un error
  // nuevo rompe el build en vez de colarse a producción.
  eslint: { ignoreDuringBuilds: false },
  // A parent package-lock.json exists at C:\Users\Mayco; pin tracing to this app
  // so Next doesn't infer the wrong workspace root.
  outputFileTracingRoot: __dirname,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
