# Lead Forge AI Brand System — Installation

## Recommended repository structure

```text
Lead-Forge/
├─ AGENTS.md
├─ CLAUDE.md
├─ .cursor/
│  └─ rules/
│     └─ lead-forge-brand-ui.mdc
├─ .github/
│  └─ copilot-instructions.md
└─ docs/
   └─ lead-forge/
      ├─ LEAD_FORGE_BRAND_SYSTEM.md
      ├─ LEAD_FORGE_PRODUCT_UI_UX_REDIGN_SPEC.md
      ├─ LEAD_FORGE_DESIGN_TOKENS.md
      ├─ LEAD_FORGE_COMPONENT_SYSTEM.md
      ├─ LEAD_FORGE_LANDING_PAGE_DIRECTION.md
      ├─ LEAD_FORGE_AI_DESIGN_GUARDRAILS.md
      └─ LEAD_FORGE_MASTER_AI_DIRECTIVE_PROMPT.md
```

## Usage

### Codex
Keep `AGENTS.md` at repository root.

### Cursor
Keep root `AGENTS.md` and `.cursor/rules/lead-forge-brand-ui.mdc`.

### Claude Code
Keep `CLAUDE.md` at repository root.

### GitHub Copilot
Keep `.github/copilot-instructions.md`.

All adapters point to the same canonical files under `docs/lead-forge/`. This prevents duplicated brand rules from drifting apart.
