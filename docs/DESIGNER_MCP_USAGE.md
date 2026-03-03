# Designer MCP v2: AI-Powered Logo, Branding, and UI Design

MCP server that lets agents create and manage designs (logo, branding, ui) under `workspace/.numex/designs/`. Now powered by AI agent (Cursor/opencode) for professional-quality output, with deterministic template fallback.

**See also:**
- **[DESIGNER.md](DESIGNER.md)** — Designer overview, capabilities, and storage
- **[DESIGNER_CLI.md](DESIGNER_CLI.md)** — Full CLI reference (all `design` commands). Many features (variations, versioning, animation, audit, consistency, palette, presets, brand-guide, design system, pipeline, figma) are available from the CLI even when not exposed as MCP tools.

---

## 1. Config

- **opencode.json**: Add `designer` under `mcp` with `type: "local"` and `command: ["npx", "tsx", "/app/scripts/mcp-servers/designer-server.ts"]` (use absolute path in container; relative from repo root per deployment).
- **.cursur/mcp.json**: Same pattern as knowledge-base: `type: "stdio"`, `command: "npm"`, `args: ["--prefix", "/app", "run", "mcp:designer"]`.
- **Workspace path**: Each tool accepts optional `workspace_path`. Default: `WORKSPACE_PATH` env or process cwd. Resolved path must exist and be writable.

---

## 2. Tools

| Tool | Description |
|------|-------------|
| `design_list` | List designs; optional `type` (logo\|branding\|ui) and `limit`. |
| `design_create` | Create design. Template or AI-powered based on params. |
| `design_show` | Get one design by `design_id`. |
| `design_update` | Update design. Merge params; re-generate when relevant params change. |
| `design_delete` | Remove metadata and all artifact files. Idempotent. |
| `design_refine` | **NEW** — Iterative AI refinement via natural language feedback. |
| `design_review` | **NEW** — AI-powered UX critique with structured feedback. |
| `design_brand_kit` | **NEW** — Generate complete brand kit (colors, typography, tokens). |
| `design_ui_component` | **NEW** — Generate React/Tailwind/Vue UI components. |
| `design_export` | **NEW** — Export SVG to PNG, ICO, favicon set, or social media image. |

---

## 3. AI Logo Generation

### Template Mode (fast, offline, deterministic)

When no AI params are provided, the template generator runs:

```
design_create(type=logo, text="MyApp", shape="circle", primary_color="#2563eb")
```

Produces a simple shape + text SVG instantly. Same as v1.

### AI Mode (professional, creative, context-aware)

Set `use_ai=true` or provide any of `style`, `industry`, `mood`, `complexity`:

```
design_create(
  type=logo,
  text="FinPay",
  use_ai=true,
  style="minimalist",
  industry="fintech",
  mood="professional",
  complexity="icon+text",
  primary_color="#2563eb"
)
```

The AI agent (Claude/GPT-4o/Qwen) generates a unique, professional SVG logo. Falls back to template if the agent is unavailable.

### AI Logo Parameters

| Param | Type | Description |
|-------|------|-------------|
| `text` | string | Brand name / logo text |
| `use_ai` | boolean | Force AI generation (auto-detected from style/industry/mood) |
| `style` | string | minimalist, bold, playful, corporate, retro, geometric, organic |
| `industry` | string | fintech, SaaS, e-commerce, health, education, technology |
| `mood` | string | professional, friendly, elegant, energetic |
| `complexity` | string | simple-icon, wordmark, icon+text, monogram |
| `primary_color` | string | Hex color (optional, AI picks if omitted) |
| `secondary_color` | string | Hex color (optional) |
| `width` | number | Canvas width in px (default 200) |
| `height` | number | Canvas height in px (default 200) |

---

## 4. Design Refinement

Iteratively improve a logo using natural language feedback:

```
design_refine(design_id="design-abc", feedback="make it more modern and use green tones")
```

The AI reads the current SVG, applies the feedback, and generates a new version. The design metadata tracks `generatedBy: "ai"`.

---

## 5. Design Review / Critique

Get structured UX feedback on any design:

```
design_review(design_id="design-abc")
```

Returns:

```json
{
  "overallScore": 8,
  "summary": "Clean and professional logo with good contrast.",
  "strengths": ["Strong visual hierarchy", "Good color harmony"],
  "improvements": ["Consider adding more whitespace", "Text could be slightly larger"],
  "accessibility": { "contrastPass": true, "notes": "WCAG AA compliant" },
  "suggestions": ["Try a rounded variant for softer feel"]
}
```

---

## 6. Brand Kit Generation

Generate a complete visual identity system:

```
design_brand_kit(industry="fintech", tone="professional", audience="enterprise")
```

Produces three files under `.numex/designs/<design_id>/`:

| File | Contents |
|------|----------|
| `brand-kit.json` | Color palette (with color theory), typography system, spacing, border-radius, logo usage rules |
| `design-tokens.css` | CSS custom properties ready to use |
| `tailwind.theme.js` | Tailwind theme extension module |

### Brand Kit JSON Structure

```json
{
  "palette": {
    "primary": { "hex": "#2563eb", "name": "Primary Blue" },
    "secondary": { "hex": "#64748b", "name": "Secondary Slate" },
    "accent": { "hex": "#f97316", "name": "Accent Orange" },
    "neutral": { "50": "#f8fafc", "100": "#f1f5f9", "...": "..." },
    "success": "#22c55e", "warning": "#eab308", "error": "#ef4444", "info": "#3b82f6"
  },
  "typography": {
    "heading": { "fontFamily": "Inter", "weights": [600, 700] },
    "body": { "fontFamily": "Inter", "weights": [400, 500] },
    "caption": { "fontFamily": "Inter", "weights": [400] },
    "scale": { "xs": "0.75rem", "sm": "0.875rem", "base": "1rem", "lg": "1.125rem" }
  },
  "spacing": { "unit": "0.25rem", "scale": [0, 1, 2, 3, 4, 6, 8, 12, 16] },
  "borderRadius": { "sm": "0.25rem", "md": "0.5rem", "lg": "0.75rem", "full": "9999px" },
  "logoUsage": { "minSize": "32px", "clearSpace": "1x height", "donts": ["Do not stretch"] }
}
```

---

## 7. UI Component Generation

Generate React/Tailwind (or Vue/HTML) components:

```
design_ui_component(
  component_type="button",
  description="Primary action button with hover states",
  framework="react",
  css_framework="tailwind"
)
```

Auto-detects the project's tech stack from `package.json` if framework/css_framework are omitted.

### Supported Component Types

button, card, input, form, modal, navigation, layout, hero, footer, sidebar

### Supported Frameworks

react, nextjs, vue, svelte, html

---

## 8. Design Export

Export SVG designs to raster formats:

```
design_export(design_id="design-abc", format="png", width=512, height=512)
design_export(design_id="design-abc", format="favicon-set")
design_export(design_id="design-abc", format="social-media")
```

| Format | Output |
|--------|--------|
| `png` | Single PNG at specified width/height |
| `ico` | 32x32 favicon |
| `favicon-set` | PNG set at 16, 32, 48, 180, 512px + SVG |
| `social-media` | 1200x630 Open Graph image |

Exports are saved under `.numex/designs/<design_id>/exports/`.

**Dependencies:** Requires `@resvg/resvg-js` and `sharp` (npm packages, no external API).

---

## 9. Context-Awareness

The Designer reads the workspace to make intelligent design decisions:

| Source | What it reads |
|--------|---------------|
| `package.json` | Project name, description, dependencies (React? Tailwind? Next.js?) |
| `tailwind.config.*` | Existing brand colors from theme config |
| `README.md` | Project description (first 30 lines) |
| `.numex/designs/` | Existing designs for consistency |

This context is automatically included in all AI prompts, so designs match the project.

---

## 10. Storage

- **Location:** `workspace/.numex/designs/<design_id>/`
- **Metadata:** `metadata.json` with type, format, artifact paths, params, `generatedBy` (ai or template)
- **Logo artifacts:** `logo.svg`
- **Brand kit artifacts:** `brand-kit.json`, `design-tokens.css`, `tailwind.theme.js`
- **UI component artifacts:** `components/<ComponentName>.tsx`
- **Exports:** `exports/` directory

---

## 11. Architecture

```
design_create / design_refine / design_review
    │
    ▼
DesignService (routing layer)
    │
    ├─ use_ai=false → logo-generator.ts (deterministic template, instant)
    │
    ├─ use_ai=true, type=logo → ai-logo-generator.ts
    │       │
    │       ├─ design-context.service.ts (reads workspace)
    │       ├─ design-prompts.ts (builds prompt)
    │       └─ agentRuntimeRouter → Cursor/opencode agent → SVG
    │                                                         │
    │                                          svg-validator.ts (extract, validate, sanitize)
    │
    ├─ type=branding → brand-generator.ts → agent → JSON brand kit
    │
    └─ type=ui → ui-generator.ts → agent → component code
```

All AI generation routes through `agentRuntimeRouter`, which selects between Cursor CLI and opencode CLI. No external image APIs are used.

---

## 12. Features Available via CLI

The following are available from the **CLI** (`design` commands). Use them from your terminal or scripts; see [DESIGNER_CLI.md](DESIGNER_CLI.md) for full reference.

| CLI command | Description |
|-------------|-------------|
| `design variations` | Generate 3–5 logo variations |
| `design history <id>` | Show version history |
| `design revert <id> --version N` | Revert to a previous version |
| `design animate <id> --animation <type>` | Add CSS animation (fade-in, bounce, rotate, pulse, etc.) |
| `design audit <id>` | WCAG accessibility audit (SVG or brand kit) |
| `design consistency` | Cross-design color/naming consistency report |
| `design palette` | Generate harmonious color palette (no design needed) |
| `design contrast <fg> <bg>` | Check WCAG contrast between two colors |
| `design presets` | List design presets; use `--preset <id>` with `design create` |
| `design brand-guide <id>` | Generate HTML/Markdown brand guidelines |
| `design system <id>` | Generate full design system (brand kit + components) |
| `design pipeline <id>` | PWA manifest, social dimensions, email header |
| `design colors` | List all colors used across designs |
| `design figma <id> --token <token>` | Export brand kit colors to Figma |

---

## 13. Quick Reference

```bash
# Template logo (fast)
design_create(type=logo, text="App")

# AI logo (professional)
design_create(type=logo, text="App", style="minimalist", industry="SaaS")

# Refine existing logo
design_refine(design_id="...", feedback="make it bolder")

# Review a design
design_review(design_id="...")

# Brand kit
design_brand_kit(industry="fintech", tone="professional")

# UI component
design_ui_component(component_type="button", description="Primary CTA")

# Export to PNG
design_export(design_id="...", format="png", width=512, height=512)

# Export favicon set
design_export(design_id="...", format="favicon-set")
```

For CLI equivalents and more commands, see [DESIGNER_CLI.md](DESIGNER_CLI.md).
