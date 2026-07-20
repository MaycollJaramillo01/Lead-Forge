# Data retention and source policy

Last reviewed: 2026-07-18.

## Persistent discovery sources

LeadForge persists business records returned by sources whose configured terms
permit the product's intended use. Each record keeps its source and task
association. Operators must verify the source and business status before any
commercial outreach.

OpenStreetMap is the primary persistent discovery source. LeadForge displays
the required OpenStreetMap attribution and treats the data under the ODbL.
Geoapify results are persisted only under the configured plan's applicable
terms and attribution requirements. A public telephone link may also be
collected from the business's official website when `robots.txt` permits the
homepage audit.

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

Official references:

- https://www.openstreetmap.org/copyright
- https://www.geoapify.com/terms-and-conditions/
- https://developers.google.com/maps/documentation/places/web-service/policies

## Yelp Places

The standard Yelp Places API integration is disabled for commercial
prospecting. Yelp API content is not persisted or exported, and legacy Yelp CSV
files and database rows were removed. The code requires
`YELP_COMMERCIAL_LICENSED=true` before any Yelp request can run; set this only
after obtaining a written commercial agreement whose terms cover the intended
use. The applicable agreement overrides this document.

Official references:

- https://terms.yelp.com/developers/api_terms/20250909_en_us/
- https://docs.developer.yelp.com/docs/places-faq

This document is an engineering control summary, not legal advice.
