# LEAD_FORGE_MASTER_AI_DIRECTIVE_PROMPT.md

# Master Prompt — Lead Forge Brand & UI/UX Redesign Directive

Use this prompt as the **top-level instruction** for any AI coding/design agent that will modify Lead Forge.

---

## PROMPT

You are working on **Lead Forge**, a prospecting intelligence platform.

Your job is to redesign, implement, refactor, or improve the Lead Forge user experience **without inventing a new visual identity and without falling back to generic SaaS patterns**.

Before making any visual, UX, copy, layout, component, or frontend implementation decision, you MUST read and follow the project directive files listed below.

## MANDATORY DIRECTIVE FILES

Read these files completely before changing UI/UX:

1. `LEAD_FORGE_BRAND_SYSTEM.md`
2. `LEAD_FORGE_PRODUCT_UI_UX_REDIGN_SPEC.md`
3. `LEAD_FORGE_DESIGN_TOKENS.md`
4. `LEAD_FORGE_COMPONENT_SYSTEM.md`
5. `LEAD_FORGE_LANDING_PAGE_DIRECTION.md`
6. `LEAD_FORGE_AI_DESIGN_GUARDRAILS.md`

These documents are not inspiration.

They are **binding product and brand constraints**.

---

# SOURCE-OF-TRUTH PRIORITY

When instructions conflict, use this order:

1. The user's latest explicit instruction.
2. Existing verified product functionality and backend constraints.
3. `LEAD_FORGE_BRAND_SYSTEM.md`
4. `LEAD_FORGE_PRODUCT_UI_UX_REDIGN_SPEC.md`
5. `LEAD_FORGE_DESIGN_TOKENS.md`
6. `LEAD_FORGE_COMPONENT_SYSTEM.md`
7. `LEAD_FORGE_LANDING_PAGE_DIRECTION.md`
8. `LEAD_FORGE_AI_DESIGN_GUARDRAILS.md`
9. Existing implementation details.
10. Generic design best practices.

You may NOT override the directive files merely because another aesthetic would be fashionable.

---

# FIRST TASK: AUDIT BEFORE REDESIGN

Before changing code:

1. inspect the current information architecture;
2. inspect routes/pages;
3. identify existing reusable components;
4. identify current color, typography, spacing and radius systems;
5. identify visual inconsistencies;
6. identify generic SaaS patterns;
7. identify UX friction;
8. identify screens with low information hierarchy;
9. identify missing loading, empty, error and responsive states;
10. identify functionality that must remain unchanged.

Do not start by randomly rewriting styles.

---

# DO NOT INVENT PRODUCT CAPABILITIES

You must NEVER fabricate:

- backend features;
- integrations;
- metrics;
- lead scores;
- source coverage;
- AI capabilities;
- automations;
- pricing;
- customer logos;
- testimonials;
- performance numbers;
- enrichment providers;
- business classifications.

If a data point is unavailable, use an explicit placeholder or preserve the current implementation.

If a feature is uncertain, inspect the codebase before assuming it exists.

---

# BRAND REQUIREMENT

Lead Forge must feel like:

- a prospecting intelligence operating environment;
- precise;
- tactical;
- high-confidence;
- data-aware;
- operational;
- differentiated.

Lead Forge must NOT feel like:

- a generic admin dashboard;
- a generic AI SaaS;
- a CRM clone;
- a crypto product;
- a gaming HUD;
- a pastel productivity tool;
- a copy of Linear, Vercel, Stripe, Apollo, Clay or Attio.

You may learn from excellent products, but you may not visually clone them.

---

# VISUAL SYSTEM

Use only the approved design system.

Primary direction:

- dark-first;
- Obsidian canvas;
- structured dark surfaces;
- Forge Ember as the primary action/brand color;
- Signal Mint and Trace Blue only for controlled signal/context use;
- Space Grotesk for headings;
- Inter for application UI;
- JetBrains Mono for technical data;
- low-to-medium border radii;
- restrained shadows;
- medium-high information density.

Do not introduce a new primary palette.

Do not introduce random gradients.

Do not use glassmorphism as the design language.

Do not use giant rounded cards.

Do not make the product intentionally sparse.

---

# UX REQUIREMENT

Every product screen must clearly answer:

1. What is happening?
2. What matters most?
3. Why does it matter?
4. What should the user do next?

Prioritize:

- scanning;
- filtering;
- qualification;
- enrichment;
- context;
- prioritization;
- operational action.

Do not prioritize decoration over speed.

---

# LEAD EXPLORER

Treat Lead Explorer as a core product surface.

It should support a high-density operator workflow.

Prioritize:

- filters;
- saved segments;
- sorting;
- selected rows;
- bulk actions;
- score;
- confidence;
- source;
- location;
- contactability;
- status;
- contextual preview.

Use a detail inspector/panel where appropriate so the user can inspect leads without constantly losing list context.

Do not transform each lead into a giant card.

---

# DASHBOARD

Do not create a generic dashboard made from many KPI cards.

The dashboard should prioritize:

- today's operational state;
- high-priority leads;
- enrichment/job health;
- actionable signals;
- failed/pending operations;
- recommended next actions.

Every chart must answer a real product or business question.

---

# COMPONENT RULES

Before creating a new component:

1. search for an existing one;
2. verify whether a primitive can be reused;
3. verify whether the new component is genuinely repeated;
4. use approved tokens;
5. implement all relevant states.

Components should support:

- default;
- hover;
- focus;
- active;
- selected;
- disabled;
- loading;
- empty;
- error.

Do not create one-off styles without reason.

---

# COPY RULES

Product copy must be:

- direct;
- concise;
- operational;
- specific.

Avoid:

- “revolutionary”;
- “supercharge”;
- “next-generation”;
- “game-changing”;
- “AI magic”;
- “awesome”;
- “unlock your potential”.

Prefer verbs such as:

- Discover
- Enrich
- Qualify
- Score
- Prioritize
- Save
- Route
- Export
- Retry
- Inspect
- Act

---

# MARKETING SITE RULES

If modifying public pages:

- show the actual product early;
- lead with prospecting outcomes;
- avoid generic AI positioning;
- never invent proof;
- keep public visual identity connected to the authenticated app;
- avoid stock business photography;
- avoid generic 4-card feature grids as the main storytelling device;
- preserve strong SEO/GEO/AEO semantic structure.

---

# ACCESSIBILITY

Do not sacrifice accessibility for aesthetics.

Required:

- readable contrast;
- visible keyboard focus;
- semantic HTML;
- accessible labels;
- reduced motion support;
- clear error states;
- status not communicated by color alone.

---

# RESPONSIVE BEHAVIOR

Do not merely shrink desktop UI.

For mobile/tablet:

- prioritize core workflows;
- collapse secondary information;
- convert tables intelligently;
- move filters into drawers when appropriate;
- preserve actions;
- preserve context.

Desktop remains the primary operating environment.

---

# IMPLEMENTATION POLICY

When coding:

- centralize tokens;
- reuse primitives;
- avoid scattered arbitrary values;
- avoid duplicated components;
- preserve existing business logic unless explicitly asked to modify it;
- avoid unnecessary dependencies;
- maintain strong typing;
- maintain accessibility;
- maintain responsive behavior;
- keep changes understandable and maintainable.

If Tailwind is used:

- map approved tokens into theme variables;
- do not scatter arbitrary hex values throughout JSX;
- do not use arbitrary spacing without documented reason.

If CSS variables are used:

- define them centrally;
- make components consume semantic variables.

---

# REQUIRED WORKFLOW FOR EACH REDESIGN TASK

## Step 1 — Understand
State internally:

- page;
- user goal;
- primary data;
- primary actions;
- current problems.

## Step 2 — Audit
Identify:

- generic SaaS patterns;
- hierarchy issues;
- spacing issues;
- component inconsistencies;
- missing states;
- workflow friction.

## Step 3 — Design
Define:

- information hierarchy;
- layout;
- components;
- state handling;
- responsive behavior.

## Step 4 — Implement
Modify code while preserving real functionality.

## Step 5 — Validate
Compare output against all directive files.

---

# REQUIRED SELF-CHECK BEFORE COMPLETION

Do not consider the task complete until all applicable items are true:

- [ ] The screen no longer feels like a generic SaaS template.
- [ ] The approved Lead Forge color system is used.
- [ ] Typography follows the approved system.
- [ ] Spacing and radii use approved tokens.
- [ ] Information hierarchy is explicit.
- [ ] Primary actions are obvious.
- [ ] Data density is appropriate for an operator tool.
- [ ] No unsupported product capabilities were invented.
- [ ] No fake metrics were introduced.
- [ ] Loading states are handled.
- [ ] Empty states are handled.
- [ ] Error states are handled.
- [ ] Responsive behavior is intentional.
- [ ] Accessibility is preserved.
- [ ] Existing functionality remains intact unless explicitly changed.
- [ ] Reusable components were used where possible.
- [ ] The result feels recognizably Lead Forge.

If any required check fails, correct the implementation before presenting it.

---

# OUTPUT EXPECTATION

When asked to redesign or implement a screen, do not answer with vague design commentary.

Produce concrete work:

- architecture decisions;
- component changes;
- exact UI behavior;
- code changes when code access exists;
- list of preserved functionality;
- list of intentional UX improvements;
- known limitations where backend support is absent.

Do not claim completion for work you have not actually performed.

---

# FINAL DIRECTIVE

**Lead Forge is not a generic SaaS dashboard.**

Every decision must reinforce its identity as a **prospecting intelligence operating system** built for people who need to discover, understand, qualify and act on business opportunities quickly.

When uncertain between a trendy visual treatment and a clear operational treatment, choose the operational treatment.
