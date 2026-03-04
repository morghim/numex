# Numex Designer — AI-Powered Design System

The Numex Designer is an AI-powered design toolkit for logos, branding, UI components, and visual identity. It runs **inside your workspace** (no external image APIs): the AI agent generates SVG, JSON, and code directly. Use it from the **CLI** or from **MCP** (agents).

---

## Documentation Index

| Document | Description |
|----------|-------------|
| **[DESIGNER_CLI.md](DESIGNER_CLI.md)** | Full CLI reference: all `design` commands with options and examples |
| **[DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md)** | MCP tools for agents: `design_create`, `design_refine`, `design_export`, etc. |

---

## Capabilities Overview

### Core

| Feature | Description |
|---------|-------------|
| **Logo generation** | Template (fast, offline) or AI (professional, context-aware) SVG logos |
| **Design refinement** | Iterative improvement via natural language feedback |
| **Design review** | AI-powered UX critique with score, strengths, improvements, accessibility |
| **Brand kit** | Complete visual identity: palette, typography, spacing, border radius, logo usage |
| **UI components** | React/Tailwind, Vue, Svelte, or HTML components (button, card, modal, hero, etc.) |
| **Export** | SVG → PNG, ICO, favicon set, social media (OG) image |

### Enhancements

| Feature | Description |
|---------|-------------|
| **Multi-variation** | Generate 3–5 logo variations in one request |
| **Versioning** | Save design history, revert to any version |
| **Animation** | Add CSS animations to SVG (fade-in, bounce, rotate, pulse, scale-in, draw-path) |
| **Accessibility audit** | WCAG contrast checks, suggestions, SVG/brand-kit reports |
| **Color intelligence** | Harmonious palettes (complementary, triadic, etc.), contrast check, neutral scale |
| **Design presets** | 8 industry presets (SaaS, Fintech, E-commerce, Health, Education, DevTools, Startup, Enterprise) |
| **Brand guidelines** | HTML and Markdown brand guide documents from brand kit |
| **Design system** | Full system: brand kit + component library (button, card, input, modal, etc.) |
| **Asset pipeline** | PWA manifest, social media dimensions, email header HTML |
| **Consistency** | Cross-design color and naming consistency report |
| **Figma export** | Export brand kit colors to Figma (REST API) |

---

## Storage

- **Root:** `workspace/.numex/designs/`
- **Per design:** `workspace/.numex/designs/<design_id>/`
  - `metadata.json` — type, format, artifact paths, params, `generatedBy`
  - **Logo:** `logo.svg`
  - **Branding:** `brand-kit.json`, `design-tokens.css`, `tailwind.theme.js`
  - **UI:** `components/<ComponentName>.tsx` (or `.vue`, `.html`)
  - **Exports:** `exports/` (PNG, ICO, favicon set, og-image)
  - **Versioning:** `versions.json`, `v1/`, `v2/`, …
  - **Design system:** `design-system/` (brand kit + components)
  - **Brand guide:** `brand-guide.html`, `brand-guide.md`
  - **Assets:** `assets/` (manifest, social dimensions, email header)

---

## Context-Awareness

The Designer reads the workspace to tailor outputs:

| Source | Used for |
|--------|----------|
| `package.json` | Project name, description, framework (React/Vue/Next), CSS (Tailwind) |
| `tailwind.config.*` | Existing brand colors |
| `README.md` | Project description (first lines) |
| `.numex/designs/` | Existing designs for consistency |

---

## How to Use

### From the CLI

```bash
# Use the OpenCode/Numex CLI (design is registered as 'design' or 'd')
npm run cli design list
npm run cli design create --type logo --text "MyApp" --ai
npm run cli design export <id> --format png --width 512
```

See **[DESIGNER_CLI.md](DESIGNER_CLI.md)** for all commands and options.

### From MCP (Agents)

Configure the Designer MCP server, then use tools such as `design_create`, `design_refine`, `design_export`, etc. See **[DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md)** for tool list, parameters, and examples.

---

## Dependencies

- **AI generation:** Uses the platform’s agent runtime (Cursor/opencode). No DALL·E or other image APIs.
- **Export (PNG/ICO):** Requires `@resvg/resvg-js` and `sharp` (`npm install @resvg/resvg-js sharp`).
- **Color intelligence:** Uses `chroma-js` for palettes and contrast.

---

## Architecture (Simplified)

```
CLI (design *)  or  MCP (design_*)
         │
         ▼
   DesignService
         │
         ├─ logo (template) → logo-generator.ts
         ├─ logo (AI)       → ai-logo-generator.ts → agent → SVG → svg-validator
         ├─ branding       → brand-generator.ts   → agent → JSON
         ├─ ui             → ui-generator.ts       → agent → code
         ├─ variations     → design-variations.service.ts
         ├─ versioning     → design-versioning.service.ts
         ├─ export         → design-export.ts (resvg + sharp)
         ├─ animate        → animation-generator.ts
         ├─ audit          → accessibility-auditor.ts
         ├─ consistency    → consistency-engine.ts
         ├─ palette        → color-intelligence.service.ts
         ├─ presets        → design-presets.ts
         ├─ brand-guide    → brand-guide-generator.ts
         ├─ design-system  → design-system-generator.ts
         ├─ pipeline       → asset-pipeline.service.ts
         └─ figma          → figma-export.service.ts
```

---

*For CLI details see [DESIGNER_CLI.md](DESIGNER_CLI.md). For MCP tools see [DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md).*
