# Designer CLI Reference

Full reference for the `design` CLI commands (alias `d`). Use with the OpenCode/Numex CLI:

```bash
npm run cli design <subcommand> [options]
# or
npm run cli d <subcommand> [options]
```

**Workspace:** Most commands accept `-w, --workspace <path>`. Default is the current working directory (`process.cwd()`).

**JSON output:** Many commands support `--json` for machine-readable output.

---

## Table of Contents

1. [create](#create) — Create a design (logo, branding, UI)
2. [list](#list) — List designs
3. [get](#get) — Show design metadata
4. [delete](#delete) — Delete a design
5. [refine](#refine) — AI refine a logo
6. [review](#review) — AI design critique
7. [variations](#variations) — Generate logo variations
8. [history](#history) — Version history
9. [revert](#revert) — Revert to a version
10. [export](#export) — Export to PNG/ICO/favicon/social
11. [animate](#animate) — Add animation to SVG
12. [audit](#audit) — Accessibility audit
13. [consistency](#consistency) — Cross-design consistency
14. [palette](#palette) — Color palette generation
15. [contrast](#contrast) — WCAG contrast check
16. [presets](#presets) — List design presets
17. [brand-guide](#brand-guide) — Generate brand guidelines
18. [system](#system) — Generate design system
19. [pipeline](#pipeline) — Asset pipeline (PWA, social, email)
20. [colors](#colors) — Colors used across designs
21. [figma](#figma) — Export to Figma

---

## create

Create a new design (logo, branding, or UI component).

```bash
design create --type <logo|branding|ui> [options]
```

### Required

| Option | Description |
|--------|-------------|
| `--type <type>` | `logo`, `branding`, or `ui` |

### Logo options

| Option | Description | Default |
|--------|-------------|---------|
| `--text <text>` | Brand name / logo text | (from workspace) |
| `--style <style>` | minimalist, bold, playful, corporate, geometric, organic, retro | — |
| `--industry <industry>` | Industry context | — |
| `--mood <mood>` | professional, friendly, energetic, calming, trustworthy | — |
| `--complexity <complexity>` | simple-icon, wordmark, icon+text, monogram | — |
| `--primary-color <color>` | Primary color (hex) | — |
| `--secondary-color <color>` | Secondary color (hex) | — |
| `--width <n>` | Canvas width in px | 200 |
| `--height <n>` | Canvas height in px | 200 |
| `--ai` | Use AI generation | false |
| `--preset <id>` | Apply preset (see `design presets`) | — |
| `--id <id>` | Custom design ID | (auto-generated) |

### Branding options (type=branding)

| Option | Description |
|--------|-------------|
| `--tone <tone>` | Brand tone |
| `--audience <audience>` | Target audience |

### UI options (type=ui)

| Option | Description |
|--------|-------------|
| `--component <type>` | button, card, input, form, modal, navigation, hero, footer |
| `--framework <fw>` | react, vue, nextjs, svelte, html |
| `--css <css>` | tailwind, css-modules, plain |
| `--description <desc>` | Component description |

### Global

| Option | Description |
|--------|-------------|
| `-w, --workspace <path>` | Workspace path |

### Examples

```bash
# Template logo (fast, offline)
design create --type logo --text "MyApp"

# AI logo with style and industry
design create --type logo --text "FinPay" --ai --style minimalist --industry fintech

# Apply preset
design create --type logo --preset saas-modern --text "MySaaS"

# Brand kit
design create --type branding --industry fintech --tone professional --audience enterprise

# UI component
design create --type ui --component button --framework react --css tailwind --description "Primary CTA"
```

---

## list

List all designs in the workspace.

```bash
design list [options]
# alias: design ls
```

| Option | Description | Default |
|--------|-------------|---------|
| `--type <type>` | Filter: logo, branding, ui | — |
| `--limit <n>` | Max results | 50 |
| `--json` | Output as JSON | — |
| `-w, --workspace <path>` | Workspace path | cwd |

### Examples

```bash
design list
design list --type logo --limit 10
design list --json
```

---

## get

Show metadata and artifact paths for a design.

```bash
design get <id> [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

### Examples

```bash
design get design-abc123
design get design-abc123 --json
```

---

## delete

Delete a design and all its artifacts. Idempotent.

```bash
design delete <id> [options]
# alias: design rm
```

| Option | Description |
|--------|-------------|
| `-w, --workspace <path>` | Workspace path |

---

## refine

Refine an existing logo using AI and natural language feedback.

```bash
design refine <id> --feedback "<text>" [options]
```

| Option | Description |
|--------|-------------|
| `--feedback <text>` | **Required.** Refinement instructions (e.g. "make it more modern and use green") |
| `-w, --workspace <path>` | Workspace path |

### Examples

```bash
design refine design-abc --feedback "make it bolder and use blue"
design refine design-abc --feedback "simplify the icon, keep the wordmark"
```

---

## review

Get an AI-powered design critique (score, strengths, improvements, accessibility).

```bash
design review <id> [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

### Example output (summary)

- Score (e.g. 8/10)
- Summary, strengths, improvements
- Accessibility: contrast pass/fail and notes
- Suggestions

---

## variations

Generate 3–5 logo variations (AI when available, template fallback).

```bash
design variations [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--text <text>` | Brand name | — |
| `--style <style>` | Style | — |
| `--industry <industry>` | Industry | — |
| `--mood <mood>` | Mood | — |
| `--count <n>` | Number of variations (2–5) | 3 |
| `--primary-color <color>` | Primary color | — |
| `--secondary-color <color>` | Secondary color | — |
| `-w, --workspace <path>` | Workspace path | cwd |

### Examples

```bash
design variations --text "App" --count 4
design variations --text "Pay" --industry fintech --count 5
```

---

## history

Show version history for a design.

```bash
design history <id> [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

---

## revert

Revert a design to a previous version (by version number).

```bash
design revert <id> --version <n> [options]
```

| Option | Description |
|--------|-------------|
| `--version <n>` | **Required.** Version number to restore (e.g. 1) |
| `-w, --workspace <path>` | Workspace path |

### Example

```bash
design revert design-abc --version 1
```

---

## export

Export a design’s SVG to PNG, ICO, favicon set, or social media image.

```bash
design export <id> --format <format> [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--format <format>` | **Required.** `png`, `ico`, `favicon-set`, `social-media` | — |
| `--width <n>` | Width in px (for png) | 512 |
| `--height <n>` | Height in px (for png) | 512 |
| `-w, --workspace <path>` | Workspace path | cwd |

### Format behavior

| Format | Output |
|--------|--------|
| `png` | Single PNG at given width/height |
| `ico` | 32×32 favicon |
| `favicon-set` | PNGs at 16, 32, 48, 180, 512 + SVG |
| `social-media` | 1200×630 Open Graph image |

Files are written under `.numex/designs/<id>/exports/`.

### Examples

```bash
design export design-abc --format png --width 512 --height 512
design export design-abc --format favicon-set
design export design-abc --format social-media
```

---

## animate

Add a CSS animation to an SVG design and optionally generate an HTML preview.

```bash
design animate <id> --animation <type> [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--animation <type>` | **Required.** fade-in, draw-path, bounce, rotate, pulse, scale-in | — |
| `--duration <s>` | Duration in seconds | 1 |
| `--delay <s>` | Delay in seconds | 0 |
| `--repeat <mode>` | once, infinite | once |
| `--preview` | Generate HTML preview file | — |
| `-w, --workspace <path>` | Workspace path | cwd |

Output: `animated-<original-svg-name>` in the design folder; with `--preview`, also `preview.html`.

### Examples

```bash
design animate design-abc --animation fade-in --duration 2
design animate design-abc --animation pulse --repeat infinite --preview
```

---

## audit

Run a WCAG accessibility audit on a design (SVG or brand kit).

```bash
design audit <id> [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

For logo designs: checks SVG (viewBox, title, role, colors, contrast). For branding: checks brand kit palette and typography. Also prints suggested fixes when issues exist.

---

## consistency

Check cross-design consistency (colors, naming) across all designs in the workspace.

```bash
design consistency [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

Output: total designs, consistency score, color consistency flag, summary, and list of issues.

---

## palette

Generate a harmonious color palette (no design required).

```bash
design palette [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--base <color>` | Base color (hex) | #2563eb |
| `--harmony <type>` | complementary, analogous, triadic, split-complementary, tetradic | complementary |
| `--count <n>` | Number of colors | 5 |
| `--neutral` | Also output a neutral scale (50–900) | — |
| `--json` | Output as JSON | — |

### Examples

```bash
design palette --base "#ff0000" --harmony triadic --count 5
design palette --harmony analogous --neutral --json
```

---

## contrast

Check WCAG contrast ratio between two colors.

```bash
design contrast <fg> <bg>
```

Arguments: foreground color (hex), background color (hex). Output: ratio, WCAG AA pass/fail, WCAG AAA pass/fail.

### Example

```bash
design contrast "#000000" "#ffffff"
design contrast "#2563eb" "#f8fafc"
```

---

## presets

List available design presets; optionally filter by industry.

```bash
design presets [options]
```

| Option | Description |
|--------|-------------|
| `--industry <industry>` | Filter by industry (partial match) |
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path (not used for list, but accepted) |

### Preset IDs

- `saas-modern` — Modern SaaS
- `fintech-trust` — Fintech Trust
- `ecommerce-vibrant` — E-commerce Vibrant
- `health-calm` — Health & Wellness
- `education-friendly` — Education Friendly
- `dev-tools` — Developer Tools
- `startup-bold` — Startup Bold
- `enterprise-classic` — Enterprise Classic

Use with create: `design create --type logo --preset saas-modern --text "MyApp"`.

---

## brand-guide

Generate HTML and/or Markdown brand guidelines from a branding design.

```bash
design brand-guide <id> [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--format <fmt>` | html, markdown, both | both |
| `-w, --workspace <path>` | Workspace path | cwd |

Requires a design of type `branding` with `brand-kit.json`. Writes `brand-guide.html` and/or `brand-guide.md` into the design folder.

---

## system

Generate a full design system: brand kit + component library (button, card, input, modal, navigation, hero, footer by default).

```bash
design system <id> [options]
```

| Option | Description |
|--------|-------------|
| `--components <list>` | Comma-separated component types (default: button, card, input, modal, navigation, hero, footer) |
| `--industry <industry>` | Industry context |
| `--tone <tone>` | Brand tone |
| `--audience <audience>` | Target audience |
| `-w, --workspace <path>` | Workspace path |

Output is under `.numex/designs/<id>/design-system/` (brand-kit, tokens, components, index).

---

## pipeline

Run the asset pipeline: generate PWA manifest, social media dimensions, and/or email header template.

```bash
design pipeline <id> [options]
```

| Option | Description |
|--------|-------------|
| `--pwa` | Generate PWA manifest (icons list, manifest.json) |
| `--social` | Generate social media dimensions (e.g. Twitter, LinkedIn, GitHub) |
| `--email` | Generate email header HTML template |
| `-w, --workspace <path>` | Workspace path |

Generated files go under the design’s `assets/` directory (metadata/config; actual raster assets come from `design export`).

---

## colors

List all colors used across designs in the workspace, with which designs use them.

```bash
design colors [options]
```

| Option | Description |
|--------|-------------|
| `--json` | Output as JSON |
| `-w, --workspace <path>` | Workspace path |

---

## figma

Export brand kit colors to Figma (REST API). Requires a branding design with `brand-kit.json`.

```bash
design figma <id> --token <token> [options]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--token <token>` | **Required.** Figma personal access token |
| `--project-name <name>` | Project name for Figma file | Design System |
| `-w, --workspace <path>` | Workspace path | cwd |

Note: Full Figma integration may require the Figma Plugin API; this command performs a best-effort REST export.

---

## Quick reference

```bash
# Create
design create --type logo --text "App" --ai
design create --type logo --preset saas-modern --text "MyApp"
design create --type branding --industry fintech
design create --type ui --component button --framework react

# List & inspect
design list
design get <id>

# Refine & review
design refine <id> --feedback "make it bolder"
design review <id>

# Variations & versioning
design variations --text "App" --count 3
design history <id>
design revert <id> --version 1

# Export & animate
design export <id> --format png --width 512
design export <id> --format favicon-set
design animate <id> --animation fade-in --preview

# Quality & consistency
design audit <id>
design consistency
design palette --base "#2563eb" --harmony triadic
design contrast "#000" "#fff"

# Presets & guides
design presets
design presets --industry technology
design brand-guide <id>
design system <id>
design pipeline <id> --pwa --social
design colors
design figma <id> --token <FIGMA_TOKEN>
```

---

*See [DESIGNER.md](DESIGNER.md) for overview and [DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md) for MCP tools.*
