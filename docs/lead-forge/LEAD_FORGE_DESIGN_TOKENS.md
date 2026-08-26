# LEAD_FORGE_DESIGN_TOKENS.md

# Lead Forge — Design Tokens & Visual Foundation

> **STATUS:** AUTHORITATIVE  
> **SCOPE:** Entire Lead Forge product, marketing surfaces, authenticated app, internal tools, components and future UI.  
> **RULE:** No AI, designer or developer may introduce a new visual token when an approved token already exists.

---

## 1. Purpose

This document defines the **canonical visual tokens** for Lead Forge.

It exists to prevent:

- arbitrary colors;
- random spacing;
- inconsistent typography;
- uncontrolled border radii;
- duplicated shadows;
- one-off component styling;
- generic SaaS aesthetics;
- AI-generated design drift.

If another document proposes a visual value that conflicts with this file, **this file wins for raw design tokens**.

---

# 2. Brand Character

Lead Forge must visually communicate:

- precision;
- signal detection;
- commercial intelligence;
- operational control;
- industrial refinement;
- speed;
- confidence;
- data density without chaos.

Lead Forge must **NOT** look like:

- a generic startup dashboard;
- a crypto exchange;
- a gaming HUD;
- a cybersecurity movie interface;
- a pastel productivity app;
- a clone of Linear, Vercel, Stripe, Attio, Apollo or Clay;
- a glassmorphism template.

---

# 3. Core Color System

## 3.1 Neutral Foundations

| Token | Value | Mandatory use |
|---|---:|---|
| `--lf-bg-canvas` | `#0B0F14` | Main application background |
| `--lf-bg-surface-1` | `#111720` | Primary panels |
| `--lf-bg-surface-2` | `#171F2A` | Raised/secondary panels |
| `--lf-bg-surface-3` | `#1D2733` | Hover/selected structured surfaces |
| `--lf-bg-input` | `#0F151D` | Inputs, command surfaces |
| `--lf-border-subtle` | `#222D3A` | Default borders |
| `--lf-border-strong` | `#314052` | Strong separators / focused structures |

### Rules

- The interface is **dark-first**.
- Pure black `#000000` is prohibited as a normal surface.
- Main surfaces must be differentiated primarily by **tone and border**, not giant shadows.
- Never create random gray values outside this scale unless explicitly approved.

---

## 3.2 Text Colors

| Token | Value | Mandatory use |
|---|---:|---|
| `--lf-text-primary` | `#F3F7FB` | Primary text |
| `--lf-text-secondary` | `#B0BBC8` | Secondary information |
| `--lf-text-muted` | `#7D8A99` | Low-priority metadata |
| `--lf-text-disabled` | `#596675` | Disabled content |
| `--lf-text-inverse` | `#0B0F14` | Text over bright brand surfaces |

### Rules

- Important labels must not use muted text.
- Body text must meet WCAG AA contrast.
- Do not communicate status using color alone.

---

## 3.3 Brand / Action Colors

| Token | Value | Role |
|---|---:|---|
| `--lf-brand-ember` | `#FF6A2A` | Primary action / brand signature |
| `--lf-brand-ember-hover` | `#FF7B42` | Primary hover |
| `--lf-brand-ember-pressed` | `#E85418` | Pressed/active |
| `--lf-brand-ember-soft` | `rgba(255,106,42,.12)` | Selected/soft brand background |
| `--lf-signal-mint` | `#61E7B6` | Positive signal / qualified state |
| `--lf-signal-mint-soft` | `rgba(97,231,182,.11)` | Mint soft state |
| `--lf-trace-blue` | `#59B8FF` | Information / trace / contextual intelligence |
| `--lf-trace-blue-soft` | `rgba(89,184,255,.11)` | Blue soft state |

### Mandatory usage

`Forge Ember` is the **primary identity color**.

Use it for:

- principal CTA;
- selected high-value action;
- active brand mark details;
- high-priority interactive emphasis.

Do **not** use Ember for:

- every icon;
- every badge;
- every metric;
- entire sections;
- decorative gradients.

---

# 4. Semantic Colors

| Token | Value |
|---|---:|
| `--lf-success` | `#39D98A` |
| `--lf-warning` | `#F4B740` |
| `--lf-danger` | `#FF5D5D` |
| `--lf-info` | `#4CB3FF` |

### Rules

Semantic colors are reserved for semantic meaning.

Examples:

- success = completed enrichment, valid contact, completed job;
- warning = partial data, attention required;
- danger = failed job, destructive action, invalid state;
- info = neutral system context.

Never use semantic colors as arbitrary decoration.

---

# 5. Color Distribution

Recommended visual weight per screen:

- **65–75%** neutral dark surfaces;
- **15–25%** text and border system;
- **5–10%** active brand + signal colors.

A normal screen must not visually compete using multiple bright colors at once.

---

# 6. Gradients

## Allowed

Only subtle functional gradients.

Example:

```css
background: linear-gradient(
  180deg,
  rgba(255,255,255,.025),
  rgba(255,255,255,0)
);
```

## Prohibited

- purple-to-blue SaaS gradients;
- rainbow gradients;
- large glowing background gradients;
- neon orange full-screen gradients;
- gradient borders on every component;
- gradients used merely to appear “premium”.

---

# 7. Typography

## 7.1 Approved Fonts

### Brand / Headings

`Space Grotesk`

Allowed weights:

- 500
- 600
- 700

### Product UI / Body

`Inter`

Allowed weights:

- 400
- 500
- 600
- 700 only for rare emphasis

### Technical / Data

`JetBrains Mono`

Allowed weights:

- 400
- 500
- 600

---

# 8. Type Scale

| Token | Size | Line height | Font |
|---|---:|---:|---|
| `display-xl` | 48px | 52px | Space Grotesk 700 |
| `display-lg` | 40px | 44px | Space Grotesk 700 |
| `heading-1` | 32px | 38px | Space Grotesk 700 |
| `heading-2` | 26px | 32px | Space Grotesk 600 |
| `heading-3` | 21px | 27px | Space Grotesk 600 |
| `heading-4` | 18px | 24px | Space Grotesk 600 |
| `body-lg` | 16px | 24px | Inter 400/500 |
| `body-md` | 14px | 21px | Inter 400/500 |
| `body-sm` | 13px | 18px | Inter 400/500 |
| `label-md` | 12px | 16px | Inter 600 |
| `label-sm` | 11px | 14px | Inter 600 |
| `data-md` | 13px | 18px | JetBrains Mono 500 |
| `data-sm` | 11px | 15px | JetBrains Mono 500 |

### Rules

- Product UI defaults to `body-md`.
- Do not make dashboard typography oversized.
- Metrics may use Space Grotesk or JetBrains Mono depending on context.
- Avoid all-uppercase paragraph copy.
- Uppercase is allowed only for very short metadata labels.

---

# 9. Letter Spacing

- large headings: `-0.02em`
- medium headings: `-0.015em`
- body: `0`
- small uppercase labels: `0.04em`
- monospace values: `0`

---

# 10. Spacing System

Use an **8px-based system** with controlled 4px increments.

| Token | Value |
|---|---:|
| `space-0` | 0 |
| `space-1` | 4px |
| `space-2` | 8px |
| `space-3` | 12px |
| `space-4` | 16px |
| `space-5` | 20px |
| `space-6` | 24px |
| `space-8` | 32px |
| `space-10` | 40px |
| `space-12` | 48px |
| `space-16` | 64px |
| `space-20` | 80px |

### Product defaults

- compact control gap: 8px;
- card/panel internal padding: 16–20px;
- major section gap: 24–32px;
- page horizontal padding desktop: 24px;
- dense table cell horizontal padding: 12–16px.

### Prohibited

- arbitrary values such as 17px, 27px, 37px without documented reason;
- huge 80–120px empty gaps inside the authenticated product.

---

# 11. Radius System

| Token | Value |
|---|---:|
| `radius-xs` | 4px |
| `radius-sm` | 6px |
| `radius-md` | 8px |
| `radius-lg` | 10px |
| `radius-xl` | 14px |
| `radius-pill` | 999px |

### Usage

- table selection / small controls: 4–6px;
- buttons: 8px;
- inputs: 8px;
- cards: 10px;
- modal/dialog: 14px;
- pills only for genuine tags/status indicators.

### Prohibited

- 20px+ card radii;
- “pill everywhere” styling;
- inconsistent radii per page.

---

# 12. Border System

Default:

```css
border: 1px solid var(--lf-border-subtle);
```

Strong:

```css
border: 1px solid var(--lf-border-strong);
```

Focused interactive control:

```css
border-color: var(--lf-trace-blue);
box-shadow: 0 0 0 3px rgba(89,184,255,.14);
```

### Rule

Use border and surface contrast before shadows.

---

# 13. Shadow System

## Approved

```css
--shadow-1:
  0 1px 2px rgba(0,0,0,.24);

--shadow-2:
  0 6px 20px rgba(0,0,0,.24);

--shadow-overlay:
  0 20px 60px rgba(0,0,0,.38);
```

## Prohibited

- colored neon shadows;
- 40px blur behind every card;
- “floating card” styling across the entire app.

---

# 14. Layout Tokens

## Desktop

- sidebar expanded: `240px`;
- sidebar compact: `72px`;
- top bar: `60px`;
- detail inspector: `360–420px`;
- content padding: `24px`;
- minimum desktop breakpoint: `1200px`.

## Tablet

- collapsed sidebar or navigation drawer;
- content padding: `20px`.

## Mobile

- content padding: `16px`;
- no direct table shrink-to-fit;
- transform dense tables into purpose-built mobile rows/cards.

---

# 15. Grid

Authenticated product:

- fluid width;
- no artificial 1200px centered marketing container;
- use a 12-column grid only where it helps;
- primary workflow surfaces may use full available width.

Marketing site:

- max content width: `1280px`;
- text-readable widths should be narrower.

---

# 16. Iconography

Preferred:

- one icon family only;
- Lucide-style or equivalent clean geometric stroke system;
- default size: 16px;
- primary navigation: 18px;
- major empty-state icon: maximum 28px.

### Prohibited

- emoji as UI icons;
- mixing filled and outlined icon families;
- random 3D icons;
- icon gradients.

---

# 17. Data Visualization

Charts must use:

- neutral scaffolding;
- one dominant highlight;
- semantic colors only when needed;
- direct labels where possible;
- minimal legends.

Prohibited:

- rainbow charts;
- excessive doughnut charts;
- 3D charts;
- decorative chart backgrounds;
- charts with no decision-making purpose.

---

# 18. Motion Tokens

| Motion | Duration |
|---|---:|
| micro | 100–140ms |
| standard | 160–200ms |
| panel | 220–260ms |
| modal | 220–280ms |

Recommended easing:

```css
cubic-bezier(.2,.8,.2,1)
```

### Rules

- reduce motion when user preference requests it;
- no bounce;
- no elastic spring as default;
- no delayed hover animation;
- no gratuitous page entrance animation.

---

# 19. Z-Index Scale

| Layer | Value |
|---|---:|
| base | 0 |
| sticky | 10 |
| dropdown | 30 |
| popover | 40 |
| drawer | 50 |
| modal | 60 |
| toast | 70 |
| critical overlay | 80 |

No arbitrary `z-index: 999999`.

---

# 20. Accessibility Constraints

Required:

- WCAG AA text contrast;
- visible keyboard focus;
- minimum interactive target around 40x40px for primary controls;
- table and list keyboard navigation where applicable;
- status meaning not encoded by color only;
- icon-only buttons require accessible labels.

---

# 21. Token Governance

The AI or developer must **not invent new tokens** merely because a value is convenient.

A new token is allowed only when:

1. no existing token satisfies the use case;
2. the requirement is repeated or systemic;
3. the new token is documented;
4. the token does not conflict with brand identity.

---

# 22. Automatic Rejection Conditions

Reject a design if it:

- introduces unauthorized purple as a primary brand color;
- uses giant rounded cards;
- uses Poppins as the main font;
- uses light gray generic SaaS styling;
- has uncontrolled whitespace;
- uses decorative glass panels;
- replaces Ember with a random blue primary CTA;
- uses inconsistent spacing;
- looks visually interchangeable with a template marketplace dashboard.

---

# 23. Source of Truth

For raw design values, this file is authoritative.

No implementation may claim “visual consistency” while ignoring these tokens.
