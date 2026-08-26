# LEAD_FORGE_COMPONENT_SYSTEM.md

# Lead Forge — Component System Specification

> **STATUS:** AUTHORITATIVE  
> **PURPOSE:** Define exactly how reusable interface components behave and look.  
> **PRINCIPLE:** Components exist to support operational workflows, not decoration.

---

# 1. Global Rules

Every component must:

1. use approved design tokens;
2. expose clear states;
3. preserve information density;
4. support keyboard use where appropriate;
5. avoid unnecessary variants;
6. use explicit names;
7. remain visually consistent across modules.

No AI may create a visually unique component when an approved primitive already exists.

---

# 2. Component Hierarchy

## Tier 1 — Primitives

- Button
- IconButton
- Input
- Textarea
- Select
- Checkbox
- Radio
- Switch
- Badge
- Tooltip
- Separator
- Avatar
- Progress
- Skeleton

## Tier 2 — Operational Components

- SearchField
- FilterBar
- FilterChip
- CommandBar
- MetricTile
- LeadScore
- ConfidenceIndicator
- SignalBadge
- StatusBadge
- SourceBadge
- DataTable
- BulkActionBar
- Pagination
- EmptyState
- ErrorState
- JobStatus
- Timeline
- ActivityItem

## Tier 3 — Product Patterns

- LeadRow
- LeadPreviewPanel
- LeadHeader
- BusinessSnapshot
- SignalsPanel
- EnrichmentPanel
- PriorityQueue
- SegmentBuilder
- SavedSegmentRow
- EnrichmentJobRow
- WorkflowRunRow
- DashboardOperationalSummary

---

# 3. Buttons

## Variants

Only these base variants are approved:

### Primary

Use for the single strongest action in a context.

- background: Forge Ember
- text: Obsidian
- hover: Forge Ember Hover
- radius: 8px
- height: 36px default

Examples:

- Run enrichment
- Save segment
- Start search

### Secondary

- dark raised surface
- subtle/strong border
- primary text

Examples:

- Export
- Duplicate
- View details

### Tertiary

- transparent
- secondary text
- hover surface

### Destructive

- danger semantic styling
- never use Ember to represent deletion

### Icon-only

- must include accessible label;
- tooltip on unfamiliar action.

## Sizes

- small: 30px
- default: 36px
- large: 42px

Do not create oversized 48–56px dashboard buttons unless the context genuinely requires it.

---

# 4. Inputs

Every input must have:

- explicit visible label where persistent context is required;
- clear focus state;
- error state;
- optional helper text;
- predictable height.

Default input height: `36px`.

Do not rely on placeholder text as the only label.

---

# 5. Search Field

Search is a first-class product action.

Required behavior:

- keyboard focus shortcut when applicable;
- clear button when text exists;
- optional command hint;
- no enormous search boxes;
- supports loading if querying remote data.

---

# 6. Badges

Badges must be compact.

Approved categories:

- status;
- source;
- signal;
- score band;
- system state;
- tag.

### Rules

- do not turn normal text into badges;
- do not use pills to decorate every metadata value;
- one badge = one semantic meaning;
- avoid rainbow badge systems.

---

# 7. Lead Score

`LeadScore` must be recognizable and consistent.

It may display:

- numeric score;
- score band;
- confidence;
- optional explanation trigger.

Never imply scientific precision if the scoring model does not support it.

No fake decimal scores unless the backend actually provides them.

---

# 8. Confidence Indicator

Approved representation:

- `High`
- `Medium`
- `Low`
- or actual backend-provided percentage if valid.

The UI must never fabricate confidence percentages.

---

# 9. Data Table

The DataTable is a core Lead Forge component.

## Required capabilities

When applicable:

- sorting;
- filtering;
- row selection;
- bulk selection;
- column visibility;
- sticky header;
- pagination or virtualization;
- loading;
- empty state;
- error state;
- keyboard navigation;
- row action menu.

## Density

Default row height:

- 44–48px

Use 52px only when a secondary information line is required.

## Cell rules

- business name receives strongest hierarchy;
- secondary metadata remains muted;
- numeric data aligns consistently;
- actions live at the right edge;
- score/status must be scannable.

## Prohibited

- giant card-like rows;
- excessive horizontal padding;
- horizontal scrolling caused by unnecessary columns;
- multiple primary CTAs inside each row.

---

# 10. Lead Row

A `LeadRow` should prioritize:

1. Business;
2. fit/score;
3. industry/category;
4. geography;
5. source;
6. contactability;
7. status;
8. freshness.

Secondary information may be progressively revealed.

Never show 15 equally weighted fields.

---

# 11. Lead Preview Panel

The preview panel exists to reduce unnecessary page navigation.

## Width

Desktop target:

`360–420px`

## Mandatory hierarchy

1. identity;
2. priority/score;
3. contact information;
4. key signals;
5. enrichment summary;
6. next action;
7. activity.

## Behavior

- opens without losing table context;
- selection remains visible;
- supports previous/next lead where useful;
- close action is obvious;
- keyboard escape closes.

---

# 12. Full Lead Detail

Use tabs or sections only when necessary.

Preferred structure:

- Overview
- Signals
- Contacts
- Enrichment
- Activity

Do not create tabs with only one or two fields.

---

# 13. Filter Bar

The filter system must make active constraints obvious.

Approved structure:

- quick filters inline;
- `More filters` opens advanced panel;
- applied filters become removable chips;
- `Clear all` exists when multiple filters are active;
- saved segment action is visible when relevant.

Avoid giant filter forms above data tables.

---

# 14. Filter Chip

Each chip must:

- show key + value where ambiguity exists;
- support removal;
- remain compact;
- never become a bright multi-color decoration.

Example:

`Industry: Roofing`

not:

`Roofing ✨`

---

# 15. Segment Builder

Segment Builder should feel powerful but controlled.

Recommended structure:

- condition group;
- field;
- operator;
- value;
- AND / OR logic;
- group nesting only if product truly supports it;
- estimated result count only if backend provides it.

Do not visually expose unsupported query capabilities.

---

# 16. Metric Tile

Metric tiles are permitted but controlled.

Use for:

- New leads
- Qualified
- Enrichment success
- Contactable
- Failed jobs

Each tile may contain:

- label;
- primary value;
- trend only if real;
- short contextual detail.

Maximum recommended top-level dashboard metric tiles: **4**.

Do not build an 8–12 tile vanity dashboard.

---

# 17. Priority Queue

This is a strategic component.

Each item should answer:

- who;
- why now;
- score/priority;
- key signal;
- next action.

It should not merely duplicate the Lead Explorer table.

---

# 18. Signal Badge / Signal Item

Signals must include context.

Preferred fields:

- signal name;
- signal source;
- detected time;
- confidence/reliability if known;
- explanation.

Avoid unexplained “intent” labels.

---

# 19. Job Status

Approved states:

- queued;
- running;
- completed;
- partial;
- failed;
- canceled.

Each state should have:

- consistent semantic treatment;
- status text;
- optional progress;
- retry when valid;
- failure explanation when available.

Never use a spinner without descriptive context for long operations.

---

# 20. Empty State

Empty states must be useful.

Required:

1. clear title;
2. one-sentence explanation;
3. next action;
4. optional secondary action.

Example:

**No leads match these filters**  
Adjust your filters or clear the active segment to expand results.

`Clear filters`

Not:

**Nothing here yet 🚀**

---

# 21. Error State

Errors must answer:

- what failed;
- whether data is safe;
- what the user can do;
- whether retry is available.

Avoid:

`Something went wrong.`

Prefer:

`Enrichment failed for 18 selected leads. No records were changed.`

---

# 22. Modal

Use modal only for:

- focused decision;
- confirmation;
- compact create/edit forms.

Do not use modal for:

- browsing large datasets;
- large lead details;
- complex filter builders;
- multi-step workflows.

Use a drawer or dedicated page instead.

---

# 23. Drawer / Inspector

Use drawer for:

- contextual detail;
- advanced filters;
- item inspection;
- non-destructive secondary actions.

Do not stack drawers.

---

# 24. Toasts

Toasts:

- concise;
- actionable when needed;
- dismiss automatically only when safe;
- errors may remain longer.

No celebratory confetti.

---

# 25. Navigation

Primary navigation items should remain limited.

Recommended:

- Dashboard
- Lead Explorer
- Segments
- Enrichment
- Scoring
- Workflows
- Analytics
- Settings

Do not expose every backend concept as a navigation item.

---

# 26. Command Bar

A global command bar may support:

- jump to module;
- find lead;
- run common action;
- open saved segment.

It must not become a fake “AI assistant” without a real purpose.

---

# 27. AI Features

If Lead Forge includes AI-assisted features, visually frame them as **intelligence tools**, not magical chat.

Preferred patterns:

- recommended next action;
- summarized business context;
- lead-fit explanation;
- signal interpretation.

Avoid:

- giant chatbot floating button;
- glowing AI orb;
- sparkle icons everywhere;
- copy such as “AI magic”.

---

# 28. Charts

Approved chart types:

- line;
- bar;
- stacked bar;
- simple area;
- distribution;
- funnel only where semantically correct.

Avoid donut charts except for rare simple part-to-whole cases.

Every chart needs a decision-relevant question.

---

# 29. Loading

Use:

- skeleton rows for tables;
- skeleton blocks for detail;
- progress for known-duration/known-count jobs;
- small inline spinner for short control-level operations.

Never replace an entire app view with a centered spinner if contextual skeletons are possible.

---

# 30. Responsive Rules

Desktop is the primary operating environment.

On mobile:

- preserve critical actions;
- collapse secondary columns;
- use structured list rows;
- convert preview panel to full-screen sheet/page;
- keep filters in a drawer.

Do not simply squeeze the desktop table.

---

# 31. Copy Rules

UI copy must be:

- specific;
- operational;
- concise;
- non-marketing.

Approved style:

- `Run enrichment`
- `12 leads selected`
- `Save as segment`
- `Contact data missing`
- `Last updated 18 min ago`

Avoid:

- `Unlock potential`
- `Supercharge`
- `Revolutionize`
- `Awesome!`
- `Let’s go!`

---

# 32. Component Reuse Rule

Before creating a component, the AI must ask internally:

1. Does a primitive already solve this?
2. Does an operational component already solve this?
3. Is the new pattern repeated?
4. Does it deserve a reusable component?

If not, compose existing primitives.

---

# 33. Anti-Template Rules

Reject any interface that includes:

- three generic KPI cards + one chart as the full dashboard;
- random glowing AI panel;
- excessive icon cards;
- huge page title area;
- unnecessarily rounded blocks;
- marketing slogans inside core workflow pages;
- generic “Welcome back” hero occupying significant vertical space.

---

# 34. Definition of Done

A component is complete only when it has:

- visual tokens;
- interaction states;
- loading state if asynchronous;
- empty/error state where relevant;
- keyboard accessibility where applicable;
- responsive behavior;
- real content constraints;
- no invented backend capability.

---

# 35. Final Rule

**Lead Forge components must feel designed for prospecting operations, not assembled from a generic UI kit.**
