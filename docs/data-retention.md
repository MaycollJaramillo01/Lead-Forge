# Data retention and source policy

Last reviewed: 2026-09-08.

## Persistent discovery sources

LeadForge persists business records returned by sources whose configured terms
permit the product's intended use. Each record keeps its source and task
association. Operators must verify the source and business status before any
commercial outreach.

Persistent sources are selected by market and industry. OpenStreetMap is the
primary source for dense categories; US trades with weak OSM coverage are
routed first to establishment-level chambers, licensing registries, configured
business feeds, structured public directories and Geoapify, with OSM as a
fallback. LeadForge displays the required OpenStreetMap attribution and treats
the data under the ODbL. Geoapify results are persisted only under the
configured plan's applicable terms and attribution requirements. Public phone
numbers may also be collected from the business's official website when
`robots.txt` permits the homepage audit.

Candidates are resolved as entities using source identifiers, normalized
phones, domains, addresses and conservative name similarity within the same
locality. Complementary fields and per-source provenance are merged into the
surviving entity; captures are not reduced to one arbitrary winner row.

Phone-required searches save only records with a non-empty normalized business
name and public phone number. `task_leads` stores immutable name, phone, source,
phone provenance, and capture-time snapshots so a historical search or its CSV
does not silently change after later enrichment.

## Google Places

Google Places results are displayed transiently. They are not written to the
`leads` table or included in CSV exports. Responses use `Cache-Control: no-store`.
The API key remains server-only. The "best opportunity" screen starts a
separate persistent OpenStreetMap/official-site search alongside the live
Google explorer; Google content is never copied into that persistent task.
The ingestion boundary also rejects `google_places` records fail-closed, even
if an internal caller accidentally sends one to a persistent task. This policy
does not delete historical rows automatically; legacy cleanup is a separate,
explicitly approved data operation.

Official references:

- https://www.openstreetmap.org/copyright
- https://www.geoapify.com/terms-and-conditions/
- https://developers.google.com/maps/documentation/places/web-service/policies

## Yelp Places

The standard Yelp Places API integration is disabled for commercial
prospecting. Yelp API content is not persisted or exported, and legacy Yelp CSV
files and database rows were removed. A future integration requires a separate
legal and engineering review before it is added.

Official references:

- https://terms.yelp.com/developers/api_terms/20250909_en_us/
- https://docs.developer.yelp.com/docs/places-faq

## Cross-border data protection (US / CA / GB)

The lead base now spans three jurisdictions. Engineering controls in place and
their legal rationale:

- **Email export gating per country** (`src/lib/outreach/emailCompliance.ts`).
  US operates under the CAN-SPAM opt-out regime. Canada requires evidence of
  conspicuous publication (`email_source_url` from the business's own site) as
  the CASL s.10(9)(b) implied-consent path — Hunter-derived or otherwise
  harvested addresses do not qualify and are excluded from Canadian email
  exports. The UK is blocked by default because PECR treats sole traders as
  individuals and the base cannot reliably distinguish them; the operator must
  set `EMAIL_COMPLIANCE_ALLOW_GB=true` after defining a sole-trader screening
  criterion. Sender identification, postal address and functional unsubscribe
  remain obligations of the sending platform.
- **No individual-person registries.** The Florida DBPR cosmetology extract was
  removed from the bulk-import sources before any import (verified zero rows):
  it lists licensed individuals with home addresses, not establishments. Bulk
  sources must be establishment-level registries.
- **Deletion/opt-out.** `contact_suppressions` never expires. A formal
  data-subject deletion procedure (PIPEDA/UK GDPR access and erasure requests)
  is still pending and must exist before campaigns run in CA/GB.
- **ODbL note.** The lead base derives in part from OpenStreetMap. Attribution
  is displayed; if a derived database is ever publicly distributed, ODbL
  share-alike obligations must be reviewed first.

## Operational records

- Failed/successful login requests are retained for 90 days.
- Export history and security audit events are retained for 365 days.
- Contact suppressions are retained without automatic expiry so an opt-out or
  do-not-contact instruction cannot silently become contactable again.
- DNC evidence, outreach batches and call dispositions require a business/legal
  retention decision before production campaigns begin.

This document is an engineering control summary, not legal advice.
