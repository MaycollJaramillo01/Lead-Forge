# LEAD_FORGE_AI_DESIGN_GUARDRAILS.md

# Lead Forge — AI Design & Implementation Guardrails

> **STATUS:** AUTHORITATIVE  
> **PURPOSE:** Prevent AI hallucination, visual drift and unsupported product invention.

## 1. Mandatory Behavior

Before modifying Lead Forge UI/UX, an AI agent must:

1. inspect the current codebase;
2. read all Lead Forge directive files;
3. identify existing functionality;
4. identify existing components;
5. preserve business logic unless the task explicitly changes it;
6. verify design decisions against the approved system.

## 2. Instruction Priority

1. latest explicit user instruction;
2. verified product/backend behavior;
3. brand system;
4. product UI/UX specification;
5. design tokens;
6. component system;
7. landing direction;
8. AI guardrails;
9. existing implementation;
10. generic best practices.

## 3. No Hallucinated Functionality

Never invent:

- integrations;
- providers;
- data sources;
- metrics;
- lead scores;
- confidence percentages;
- customer data;
- pricing;
- user roles;
- workflows;
- campaigns;
- enrichment capabilities;
- AI features.

If uncertain, inspect code.

If still unknown, use an explicit placeholder or preserve current behavior.

## 4. No Fake Data Presented as Real

Demo/mock values must be clearly identifiable as demo data.

Do not fabricate impressive numbers to make a dashboard look finished.

## 5. No Visual Drift

Never introduce:

- unauthorized primary colors;
- unapproved font families;
- arbitrary radius systems;
- random spacing;
- generic gradients;
- dominant glassmorphism;
- excessive glow;
- decorative AI effects.

## 6. No “Generic SaaS Autocomplete”

The agent must not automatically generate:

- “Welcome back, [Name]”;
- 4 KPI cards + line chart;
- purple gradient CTA;
- 24px rounded cards;
- generic analytics donuts;
- fake “AI Insights” panel;
- large whitespace to imitate luxury software;
- sparkle icons for intelligence features.

## 7. Required Screen Analysis

Before redesigning a screen, determine:

- user task;
- primary object;
- primary action;
- secondary actions;
- decision-critical information;
- current friction;
- data availability;
- asynchronous states;
- responsive behavior.

## 8. Required Design Output Quality

Every proposed screen must define:

- hierarchy;
- layout;
- components;
- interaction behavior;
- states;
- responsive adaptation;
- accessibility considerations.

Do not return only moodboard language.

## 9. Code Guardrails

When editing code:

- reuse before creating;
- centralize tokens;
- avoid arbitrary hex values in components;
- avoid arbitrary Tailwind values when semantic token exists;
- preserve types;
- preserve API contracts;
- avoid unnecessary dependencies;
- do not rewrite unrelated modules;
- do not remove functionality to simplify design.

## 10. Component Guardrails

Before creating a new component:

1. search for equivalent;
2. check approved component system;
3. determine whether it is reusable;
4. define states;
5. use approved tokens.

## 11. UX Guardrails

Prioritize:

- scan speed;
- comparison;
- context;
- prioritization;
- bulk operations;
- actionability.

Avoid:

- decorative hierarchy;
- excessive modal usage;
- navigation churn;
- hidden critical actions;
- ambiguous icon-only interaction.

## 12. AI Feature Guardrails

If AI-assisted functionality exists:

- show the reason behind recommendations where possible;
- distinguish fact from inference;
- expose confidence only if real;
- allow user verification where appropriate.

Never present inferred data as established fact.

## 13. Latino-Market Classification Guardrail

If Lead Forge includes Latino-market or Spanish-language lead identification:

- do not infer ethnicity as fact;
- use transparent signal-based language;
- retain confidence/limitations;
- distinguish language/business-market indicators from personal identity.

## 14. Copy Guardrails

Use concise operational copy.

Do not invent claims.

Do not use:

- revolutionary;
- magical;
- world-class;
- game-changing;
- unstoppable;
- best-in-class

unless independently approved and supportable.

## 15. Required Validation

Before declaring work complete:

- compare implementation to every applicable directive;
- inspect at desktop and responsive widths;
- check loading/empty/error states;
- verify focus and keyboard states;
- verify no functionality was accidentally removed;
- run applicable tests/lint/type checks;
- inspect final diff for unrelated changes.

## 16. Stop Conditions

The AI must stop and inspect rather than improvise if:

- backend behavior is unclear;
- a proposed feature is not found in code;
- brand files conflict;
- a new token seems necessary;
- a destructive refactor would be required merely for styling.

## 17. Acceptance Checklist

- [ ] Read directives.
- [ ] Audited code first.
- [ ] Did not invent capabilities.
- [ ] Did not invent metrics.
- [ ] Reused components.
- [ ] Used approved tokens.
- [ ] Preserved business logic.
- [ ] Defined interaction states.
- [ ] Checked responsive behavior.
- [ ] Checked accessibility.
- [ ] Ran validation.
- [ ] Result is recognizably Lead Forge.

## 18. Final Mandate

When uncertain, **inspect and preserve** rather than hallucinate.
