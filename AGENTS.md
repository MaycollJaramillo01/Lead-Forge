# AGENTS.md — Lead Forge

## Mandatory Product Directives

Before modifying any user-facing UI, UX, frontend component, marketing page, styling, typography, copy, responsive behavior or visual state in this repository, you MUST read these files in full:

- `docs/lead-forge/LEAD_FORGE_BRAND_SYSTEM.md`
- `docs/lead-forge/LEAD_FORGE_PRODUCT_UI_UX_REDIGN_SPEC.md`
- `docs/lead-forge/LEAD_FORGE_DESIGN_TOKENS.md`
- `docs/lead-forge/LEAD_FORGE_COMPONENT_SYSTEM.md`
- `docs/lead-forge/LEAD_FORGE_LANDING_PAGE_DIRECTION.md`
- `docs/lead-forge/LEAD_FORGE_AI_DESIGN_GUARDRAILS.md`

Use `docs/lead-forge/LEAD_FORGE_MASTER_AI_DIRECTIVE_PROMPT.md` as the detailed execution protocol.

These files are binding project constraints, not optional inspiration.

## Priority

1. Latest explicit user instruction.
2. Verified existing business logic/backend behavior.
3. Lead Forge directive files above.
4. Existing implementation.
5. Generic framework/design conventions.

## Non-negotiable rules

- Do not invent features, integrations, data sources, metrics, pricing, customers, scores or backend behavior.
- Inspect the codebase before assuming functionality.
- Preserve existing business logic unless the user explicitly asks to change it.
- Do not introduce a new visual system outside the approved tokens.
- Do not redesign Lead Forge into a generic SaaS/admin dashboard.
- Reuse existing components before creating new ones.
- Implement applicable loading, empty, error, focus, hover, selected and responsive states.
- Validate with lint/typecheck/tests available in the repository after changes.
- Do not claim completion until the implementation has been checked against the directive files.

## Product Identity

Lead Forge is a **prospecting intelligence operating environment**.

The design should optimize for:

- discovery;
- enrichment;
- qualification;
- prioritization;
- context;
- fast scanning;
- operational action.

When a trendy visual treatment conflicts with clarity or the Lead Forge identity, choose clarity and the Lead Forge identity.
