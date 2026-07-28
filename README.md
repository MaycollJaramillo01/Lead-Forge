# LeadForge

Internal platform for finding local US businesses and prioritizing those most
likely to need a website or paid-ad campaign.

The ranking is transparent and uses observable signals only:

- digital need: no site, unreachable/slow site, poor mobile support, no HTTPS;
- commercial readiness: active business, service category, address;
- contactability: public phone, email, website/contact path;
- service fit: separate website and Ads scores.

It does not infer protected traits or guarantee that a business will buy.

## License and contributions

LeadForge is proprietary software. Access to this repository does not grant
ownership or permission to distribute, sublicense, sell, or commercially
exploit the project without the owner's prior written agreement. See
[`LICENSE.md`](LICENSE.md).

Every collaborator must sign [`CONTRIBUTOR_AGREEMENT.md`](CONTRIBUTOR_AGREEMENT.md)
before a contribution is accepted.

## Architecture

Next.js App Router · Neon Postgres · Prisma migrations/introspection · Inngest ·
NextAuth · Tailwind · Vitest.

`scrape_tasks`, `leads`, and `task_leads` are the single live data model. The
request flow is:

```text
POST /api/campaigns -> scrape_tasks(queued) -> Inngest event
  -> discover -> normalize/dedupe -> audit -> opportunity score -> persist
  -> scrape_tasks(completed|error)
```

The POST returns `taskId` immediately. The UI polls `/api/tasks?id=<taskId>`.
Inngest retries failed background executions.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `DIRECT_URL`,
   `AUTH_SECRET`, and Inngest keys.

3. Apply migrations:

   ```bash
   npm run prisma:deploy
   ```

4. Create or update the approved admin user:

   ```bash
   npm run user:create -- "Admin" admin@example.com "strong-password"
   ```

5. Start Inngest locally and then Next.js:

   ```bash
   npx inngest-cli@latest dev
   npm run dev
   ```

## Search sources

- OpenStreetMap is the persistent primary discovery source.
- Geoapify can expand ZIP/bounded searches when `GEOAPIFY_API_KEY` is set.
- Google Places is a transient, server-only explorer; results are not persisted
  or exported.
- "Mejor oportunidad" also creates a separate persistent task and retains only
  leads with a business name and public phone. Search-specific contact snapshots
  remain stable even if the shared lead is enriched later.
- Standard Yelp Places is disabled for commercial prospecting unless a written
  commercial agreement explicitly permits the intended use.

## Opportunity scoring

Every persistent lead stores:

- `opportunity_score` and `opportunity_band`;
- `website_fit_score`;
- `ads_fit_score`;
- `contactability_score`;
- `score_breakdown` and the recommended service.

Leads are sorted by opportunity and contactability, not capture time. Records
without a usable public contact path are capped below the sales-ready threshold.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js |
| `npm run build` | Generate Prisma Client and build production assets |
| `npm test` | Run unit and API route tests |
| `npm run prisma:deploy` | Apply committed migrations |
| `npm run user:create -- ...` | Create/update an approved admin |
| `npm run leads:rescore` | Recompute stored opportunity scores without provider calls |
| `npm run sweep:latino-construction` | Queue the rotating priority-market tasks |

## Compliance

- Website audits respect `robots.txt`.
- Google Places responses use `Cache-Control: no-store` and remain transient.
- Yelp API content is neither persisted nor exported; legacy Yelp rows and CSVs
  were removed.
- Source and task associations are retained for traceability.
- OpenStreetMap attribution is shown for persistent search results, and public
  phones found on official websites are collected only during robots-aware audits.
- Public contact data must be reviewed before outreach.

See [docs/data-retention.md](docs/data-retention.md) for the source policy.

## Secrets

Keep real credentials in `.env` or the deployment secret store. Never prefix
server API keys with `NEXT_PUBLIC_` and rotate any credential that was exposed.
