# Lead Forge — Frontend audit and migration plan

> Audit date: 2026-08-26  
> Scope: current App Router frontend, authenticated product and public entry surfaces.  
> Constraint: preserve verified business logic, routes, API contracts and workspace isolation.

## 1. Verified product architecture

Lead Forge is a Next.js 15 App Router application using React 19, Tailwind CSS 3,
server components, Neon/Postgres, NextAuth, Inngest and a small set of client
components for polling and actions. The product currently exposes these real
surfaces:

| Route | Verified purpose |
|---|---|
| `/dashboard` | Workspace operational summary, task health, capture trend, geographic coverage and outreach readiness. |
| `/campaigns` | Discovery workflows for persistent searches, daily niches, batched niches and live Google Places review. |
| `/leads` | Filtered lead inventory, scoring, selection, bulk enrichment and export. |
| `/leads/[id]` | Full lead diagnosis, scoring, digital analysis, contact data, call brief and provenance. |
| `/exports` | Email enrichment, DNC/call/email exports, Smartlead segments, queue state and run history. |
| `/markets` | Verified market rotation context and demographic-source disclosure. |
| `/stats` | Owner-only capture and pipeline analytics. |
| `/admin` | Admin-only users, access and provider-usage status. |
| `/login` | Private credential access. |
| `/legal/privacy`, `/legal/terms` | Existing legal surfaces. |

There are no standalone product routes for Segments, Enrichment, Scoring or
Workflows. Those capabilities already exist inside `/exports`, `/leads` and
`/campaigns`; the redesign must organize and label them without inventing empty
modules or dead navigation.

## 2. Information architecture and navigation audit

The current shell expresses a useful three-step path — discover, prioritize,
activate — but it behaves like a generic SaaS sidebar:

- navigation is 288px instead of the specified 240px;
- labels describe steps, but the Lead Explorer is not visually established as
  the core operating surface;
- the top bar contains only a page label and CTA; there is no functional command
  surface for module navigation;
- the sidebar and mobile bottom bar use cyan/indigo active states that conflict
  with Forge Ember;
- the app constrains the workspace to a centered 90rem container rather than
  allowing data workflows to use the available width;
- page headers repeat marketing-style explanations and large framed blocks,
  adding vertical tax before operational content.

Migration: keep every real route, rename the visible product concepts to match
Lead Forge language, use a 240px shell, a 60px command-oriented top bar, a fluid
workspace and an honest command palette that only links to existing routes and
sections.

## 3. Visual foundation audit

The current global system is incompatible with the authoritative tokens:

- light canvas is the default instead of Obsidian `#0B0F14`;
- indigo is the primary action and cyan is the accent instead of Forge Ember;
- Manrope is used for UI instead of Inter;
- the logo uses a blue/cyan gradient and the public name is written `LeadForge`;
- radial ambient gradients, blur glows and translucent surfaces create a
  familiar AI/SaaS look;
- component radii cluster around 12–18px and cards are used around nearly every
  content group;
- motion tokens are 320–520ms with spring/reveal animations, outside the
  specified restrained 100–280ms system;
- values are split between CSS HSL variables, Tailwind aliases and arbitrary
  per-component values, so the authoritative `--lf-*` tokens are absent.

Migration: define the canonical `--lf-*` variables once, map Tailwind aliases to
them, switch to Space Grotesk / Inter / JetBrains Mono, remove decorative glows
and entrance animation, and make borders plus surface tone the primary hierarchy.

## 4. Component and interaction audit

Reusable pieces exist (`AppShell`, `WorkspaceSwitcher`, `WorkflowProgress`,
`LeadScoreBadge`) but there is no general operational primitive layer. Repeated
patterns are reimplemented in pages:

- metric tiles and panels have local variants;
- error, empty and loading states use inconsistent structure and severity;
- badges have color-first meaning and are sometimes used for ordinary metadata;
- status rows and tables use different spacing, headers and hover behavior;
- buttons are frequently 40px+ and cards use hover lift/shadow as the default;
- `SmartleadExportButton` contains several nested card systems and arbitrary
  radii;
- icon buttons generally have labels, but table navigation and row inspection
  are not keyboard-oriented;
- long-running operations usually expose useful copy, although some use only a
  spinning icon during the transition.

Migration: provide a small shared component vocabulary through semantic CSS and
focused components: flat data panels, compact status badges, data rows, skeletons,
empty/error states, a bulk action bar and a contextual inspector.

## 5. Dashboard audit

The dashboard is data-backed and already avoids fabricated values, but its
composition remains template-like:

- a three-card workflow row sits before the operational data;
- a four-KPI strip and two channel cards create repeated metric-card hierarchy;
- bento layout, large map panel and repeated framed panels read as analytics
  dashboard rather than operational briefing;
- failed, stuck and zero-yield work is only one alert instead of a persistent
  action queue;
- the most decision-relevant task state competes with coverage and trend visuals.

Migration: lead with an attention/operations queue, keep no more than four
top-level metrics, move recent tasks and outreach blockers into scannable rows,
and retain only charts/maps that answer a real operational question.

## 6. Lead Explorer audit

The route has strong real filtering and workspace isolation, but the central
workflow is weakened by presentation:

- a marketing-like hero, language panel and three stat cards delay the data;
- advanced filters live in one large expanding form and active constraints are
  not individually removable;
- desktop table rows are substantially taller than the 44–52px target because
  each cell carries multiple badges and a large score card;
- the optional grid view turns every lead into a large card;
- the table requires a 1180px minimum width and relies on horizontal scrolling;
- opening a lead navigates away and loses list context even though an existing
  scoped `/api/leads/[id]` endpoint can support a contextual inspector;
- bulk enrichment is real and functional, but the action bar is visually
  detached from the selected rows;
- the empty state is useful, while table-specific loading and error states are
  missing.

Migration: make the dense table the desktop default, retain a purpose-built
mobile list, make filters compact with removable active chips, keep selection
visible, and add a 360–420px inspector backed by the existing endpoint. The full
detail route remains available.

## 7. Lead detail audit

The detail page exposes substantial real intelligence, provenance and safe call
eligibility, but almost every subject is isolated in a separate card. The page
therefore reads as a stack of widgets rather than a lead dossier. Score, digital
analysis, probability, call brief, contact and provenance compete at the same
visual level. The call-brief panel also uses the prohibited sparkle metaphor.

Migration: create a lead header plus sticky decision rail, group facts into
business snapshot, signals/scoring, enrichment and provenance sections, retain
all existing actions and replace decorative AI cues with operational language.

## 8. Discovery, enrichment, workflows and analytics audit

- Discovery exposes real workflows but nests step navigation, tab cards and form
  cards inside a large outer card.
- Google Places results and enriched candidates are presented as two-column card
  grids instead of compact comparison rows.
- Export/activation has repeated three-card choices and a deeply nested Smartlead
  dashboard. The underlying readiness, queue, segments and runs are strong and
  should be retained.
- Markets is already row-oriented, but uses the old palette and logo language.
- Owner analytics uses four metric cards plus panels; the actual charts and
  provider/task tables are decision-relevant.
- Admin is structurally sound but shares the generic metric-card system.

Migration: use flat operational sections and rows, add stable section anchors for
existing Segments/Enrichment/Workflow capabilities, and do not add routes or
claims for unsupported modules.

## 9. States, responsive and accessibility audit

Strengths already present:

- semantic headings on most pages;
- visible labels on forms;
- skip link;
- accessible names on most icon actions;
- reduced-motion override;
- explicit inline errors for most mutations;
- workspace and record isolation in verified queries.

Gaps:

- no route-level contextual loading or error boundary for the authenticated app;
- mobile Lead Explorer falls back to generic cards;
- mobile login hides the brand panel and leaves the white logo mark nearly
  invisible on the light canvas;
- tables commonly depend on horizontal scroll without a reduced mobile data
  hierarchy;
- status is often a colored dot plus text, but several compact indicators still
  rely heavily on color;
- focus is globally visible but does not use the approved Trace Blue token;
- drawers, command interactions and table inspection states are absent.

Migration: add contextual route skeletons and error recovery, implement a
mobile lead row, use a full-screen inspector on mobile, preserve text labels for
status, and validate keyboard focus, escape handling and reduced motion.

## 10. Generic SaaS causes to remove

1. Blue/purple primary identity and cyan data accent.
2. Light-gray canvas plus white bordered cards.
3. Blue/cyan gradient logo.
4. Manrope UI typography and oversized dashboard headings.
5. Repeated `card` wrappers around metrics, forms, charts and metadata.
6. Three equal workflow cards and repeated multi-column feature cards.
7. Bento dashboard composition.
8. Glow blobs, blur backdrops and entrance reveals.
9. KPI-first hierarchy instead of exception/action-first hierarchy.
10. Lead grid cards and card-like score cells inside a data table.
11. Marketing copy inside authenticated workflow headers.
12. Sparkle icon for generated intelligence.
13. Fixed, unverified login values (`12` markets and `3d` rhythm).
14. Product name rendered as `LeadForge` instead of `Lead Forge`.
15. Public `/` redirect with no product landing page.

## 11. Preserved functionality

The redesign must retain:

- authentication and role/workspace gates;
- workspace switching and multi-tenant SQL scoping;
- all discovery providers and their persistence rules;
- task polling, status, retry and failure reasons;
- all current lead filters, pagination, sort and exports;
- bulk and per-lead enrichment;
- scoring values and explanations exactly as returned by existing data;
- DNC, timezone and contactability restrictions;
- call brief and contact actions;
- Smartlead queue protections, segments, campaign matching and run history;
- owner/admin-only visibility rules;
- legal content and attribution.

## 12. Migration sequence

1. Canonical tokens, typography and responsive foundation.
2. App shell, navigation and command surface.
3. Shared operational primitives and states.
4. Dashboard operational briefing.
5. Lead Explorer dense table, filters, bulk state and inspector.
6. Lead detail dossier.
7. Discovery, enrichment, segments, activation, markets and analytics alignment.
8. Loading, empty, error, disabled, keyboard and responsive completion.
9. Public landing page using only verified capabilities and no fabricated proof.

Each phase is validated against the authoritative directive files plus lint,
typecheck and tests. Final completion requires a responsive browser review and a
diff review for unrelated changes.

## 13. Final implementation conformance review

This comparison was completed after the nine migration phases.

| Binding directive | Implemented result | Verification |
| --- | --- | --- |
| Brand system | Obsidian/Graphite canvas, Forge Ember action, Signal Mint status, Trace Blue focus/context, flat Lead Forge mark | No cyan/indigo gradient identity or `LeadForge` display name remains in user-facing source |
| Product UI/UX redesign | Operational briefing, dense Lead Explorer, lateral inspector, lead dossier and exception/readiness hierarchy | Existing routes and mutations retained; no CRM pipeline or generic admin IA introduced |
| Design tokens | Canonical CSS variables, Tailwind mappings, Space Grotesk/Inter/JetBrains Mono, spacing, radius, elevation, motion and z-index | Token values centralized in `globals.css` and `tailwind.config.ts` |
| Component system | Buttons, inputs, badges, panels, rows, state panels, score, workflow rail and command surface share the approved primitives | Hover, focus, selected, disabled, loading, empty and error treatments are explicit |
| Landing direction | Realistic redacted product representation, outcome-first hero, Discover → Enrich → Qualify → Act narrative and one real access destination | No pricing, testimonials, customer logos, performance metrics or unsupported onboarding invented |
| AI guardrails | Removed sparkle/glow/gradient language and avoided AI-first positioning | Generated call brief remains a real existing capability but is presented as an operational document |
| Master directive | Audit-first sequence, phased implementation and validation after each phase | Lint, typecheck and 380 tests passed after every phase |

### Capability mapping without invented modules

- Scoring remains inside Lead Explorer and the lead dossier, where the verified
  score data and explanations already exist.
- Enrichment, segments and workflows remain inside `/exports`, with stable
  anchors for command navigation.
- Analytics remains the verified owner-only `/stats` surface.
- No standalone routes, endpoints, providers, scores or metrics were fabricated
  merely to match a navigation label.

### Responsive and accessibility review

- Public landing and login were visually inspected at 1280×800 and 390×844.
- The product shell uses a desktop sidebar, mobile drawer and mobile quick nav.
- Lead Explorer uses a dense desktop table and structured mobile rows; its
  inspector becomes full-screen on mobile, receives initial focus and closes on
  Escape.
- Semantic landmarks, heading order, labels, accessible icon names, live status
  regions, visible Trace Blue focus and reduced-motion behavior are retained.
- Route-level loading and recovery states now cover the authenticated workspace,
  with a contextual Lead Explorer skeleton.
