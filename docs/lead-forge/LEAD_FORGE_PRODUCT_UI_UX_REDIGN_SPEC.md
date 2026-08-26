# LEAD_FORGE_PRODUCT_UI_UX_REDIGN_SPEC.md

# Lead Forge — Product UI/UX Redesign Specification

> **STATUS:** AUTHORITATIVE  
> **SCOPE:** Authenticated product experience.  
> **GOAL:** Replace generic SaaS UI with an operator-first prospecting intelligence workspace.

## 1. Product Experience Principle

Every screen must answer:

1. What is happening?
2. What matters?
3. Why does it matter?
4. What can the user do next?

If a screen cannot answer these questions, its hierarchy is incomplete.

## 2. Core UX Principles

### Action first
Prioritize decisions and operations over decorative reporting.

### Signal over noise
Surface important lead information before secondary metadata.

### Context without navigation tax
Use contextual panels and progressive disclosure to reduce unnecessary page transitions.

### High scan speed
Operators must compare multiple leads quickly.

### Dense, not crowded
Use medium-high information density with clear hierarchy.

### Progressive detail
Show summary first; reveal detail on demand.

## 3. Primary Navigation

Recommended information architecture:

1. Dashboard
2. Lead Explorer
3. Segments
4. Enrichment
5. Scoring
6. Workflows
7. Analytics
8. Settings

Do not expose every technical backend concept in navigation.

## 4. App Shell

Desktop:

- persistent left sidebar;
- compact top bar;
- full-width work area;
- optional contextual right inspector.

Recommended dimensions:

- sidebar: 240px expanded / ~72px compact;
- top bar: ~60px;
- detail inspector: 360–420px;
- page padding: 24px.

## 5. Dashboard

The dashboard is an **operational briefing**, not a vanity analytics page.

Prioritize:

- new/qualified leads;
- priority queue;
- enrichment/job status;
- failed or stalled processes;
- important signal changes;
- recommended actions.

Recommended top-level metric count: **maximum 4**.

No dashboard should consist primarily of repeated KPI cards.

## 6. Lead Explorer

Lead Explorer is the central operating surface.

Recommended layout:

- filters / segment controls;
- central dense results table;
- contextual right-side lead inspector.

Core capabilities when supported:

- search;
- filters;
- sorting;
- saved segments;
- bulk selection;
- bulk actions;
- score;
- confidence;
- source;
- location;
- contactability;
- status;
- freshness.

Do not convert each lead into a large card on desktop.

## 7. Lead Detail

Recommended information hierarchy:

### Header
- business identity;
- location;
- score;
- status;
- primary actions.

### Business snapshot
- category;
- website;
- business description;
- phone;
- email;
- social presence;
- source.

### Signals
- detected signal;
- source;
- date;
- strength/confidence where actually supported.

### Enrichment
- known data;
- newly added data;
- missing fields;
- job state.

### Activity
- discovered;
- updated;
- enriched;
- exported;
- assigned;
- notes.

### Next action
- recommended next step only when the system can actually support it.

## 8. Tables

Rows should generally remain between **44–52px**.

Requirements:

- sticky headers when useful;
- clear sort state;
- selection;
- batch operations;
- visible active filters;
- predictable column alignment;
- compact badges;
- keyboard accessibility where feasible.

## 9. Filters

Use:

- quick filters inline;
- advanced filters in drawer/panel;
- removable active filter chips;
- saved segment option;
- reset/clear action.

Avoid:

- huge filter forms above tables;
- multi-step filtering dialogs for simple criteria.

## 10. Forms

Rules:

- visible labels;
- placeholder is not a label;
- inline validation;
- grouped sections;
- clear required/optional distinction;
- explicit destructive actions.

## 11. Actions

Primary CTA:

- one dominant action per local context;
- Forge Ember styling.

Secondary actions:

- bordered or elevated neutral surface.

Tertiary:

- text or icon action.

Avoid generic button copy such as:

- Submit
- Continue
- Click here

Prefer:

- Run enrichment
- Save segment
- Export selected
- Retry job
- Open lead

## 12. States

Each asynchronous/product surface must account for applicable:

- default;
- hover;
- focus;
- active;
- selected;
- disabled;
- loading;
- empty;
- partial;
- error;
- success.

## 13. Loading

Use contextual skeletons.

Avoid full-screen spinners except during true application initialization.

## 14. Empty States

Every empty state must explain:

- why there is no data;
- what to do next.

No vague “Nothing here yet 🚀”.

## 15. Error States

Errors must state:

- what failed;
- what was affected;
- whether data changed;
- recovery action when available.

## 16. Charts

Every chart must answer a real decision question.

Permitted examples:

- lead quality distribution;
- source quality;
- enrichment success over time;
- qualified lead trend;
- geographic opportunity distribution.

Avoid charts that exist only to fill a dashboard.

## 17. Responsive

Desktop is the principal working environment.

Mobile must support:

- reviewing leads;
- viewing details;
- basic filtering;
- critical actions;
- job/status checks.

Do not simply shrink desktop tables.

## 18. Accessibility

Required:

- WCAG AA contrast;
- visible focus;
- keyboard support;
- accessible names for icon actions;
- semantic headings;
- status not encoded only by color;
- reduced motion support.

## 19. Anti-Patterns

Reject:

- giant rounded bento blocks everywhere;
- glassmorphism-heavy dashboards;
- 8+ equal KPI cards;
- “welcome back” hero blocks;
- generic blue/purple gradient;
- huge empty spaces;
- chart walls;
- cards around every piece of content;
- chat-first UX without product justification.

## 20. Definition of Done

- [ ] Operator priority is immediately visible.
- [ ] Lead Explorer supports fast comparison.
- [ ] Context can be inspected without unnecessary navigation.
- [ ] Product data is denser but readable.
- [ ] No fake metrics/features exist.
- [ ] Loading, empty and error states exist.
- [ ] Responsive behavior is intentional.
- [ ] Keyboard/accessibility behavior is preserved.
- [ ] Visual system matches Lead Forge.
- [ ] The page cannot be mistaken for a generic SaaS template.

## 21. Final Mandate

Design for **operators making prospecting decisions**, not for Dribbble screenshots.
