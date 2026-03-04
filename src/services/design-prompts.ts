/**
 * Prompt templates for AI-powered design generation.
 * Each builder produces a structured prompt that guides the LLM to output
 * well-formed SVG, JSON brand kits, or React/Tailwind component code.
 */

import type { WorkspaceContext } from './design-context.service.js';
import { formatContextForPrompt } from './design-context.service.js';

export interface LogoPromptParams {
  text?: string;
  style?: string;
  industry?: string;
  mood?: string;
  complexity?: string;
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  archetype?: string;
  competitors?: string[];
  fontPairing?: { heading: string; body: string };
}

export interface BrandKitPromptParams {
  industry?: string;
  tone?: string;
  audience?: string;
  existingLogoDesignId?: string;
}

export interface UIComponentPromptParams {
  componentType: string;
  framework?: string;
  cssFramework?: string;
  description?: string;
  brandColors?: string[];
}

export interface RefinementPromptParams {
  feedback: string;
  existingSvg: string;
}

/**
 * Brand archetypes (Carl Jung) — the strategic foundation used by
 * every major brand agency (Pentagram, Landor, Wolff Olins).
 */
const BRAND_ARCHETYPES: Record<string, { description: string; visualTraits: string }> = {
  hero: {
    description: 'Bold, courageous, determined (Nike, FedEx, Duracell)',
    visualTraits: 'Strong angles, bold typography, dynamic movement, high contrast, powerful geometric shapes',
  },
  sage: {
    description: 'Wise, knowledgeable, informative (Google, BBC, TED)',
    visualTraits: 'Clean lines, open geometry, balanced composition, intellectual sans-serif fonts, clear hierarchy',
  },
  explorer: {
    description: 'Adventurous, independent, ambitious (Jeep, Patagonia, North Face)',
    visualTraits: 'Organic shapes, natural curves, rugged textures, earthy colors, open/expansive composition',
  },
  creator: {
    description: 'Innovative, imaginative, artistic (Adobe, Lego, Apple)',
    visualTraits: 'Creative geometry, unexpected color combinations, playful forms, clever negative space, distinctive mark',
  },
  ruler: {
    description: 'Authoritative, prestigious, leading (Mercedes, Rolex, Microsoft)',
    visualTraits: 'Symmetrical composition, contained shapes (shields, crests), serif or structured fonts, premium feel',
  },
  caregiver: {
    description: 'Nurturing, compassionate, protective (Johnson & Johnson, UNICEF)',
    visualTraits: 'Soft curves, rounded shapes, warm colors, gentle gradients, approachable typography',
  },
  magician: {
    description: 'Transformative, visionary, charismatic (Disney, Tesla, Dyson)',
    visualTraits: 'Dynamic forms, gradient transitions, implied motion, hidden meanings, sophisticated geometry',
  },
  rebel: {
    description: 'Disruptive, bold, unconventional (Harley-Davidson, Virgin, Diesel)',
    visualTraits: 'Edgy angles, stark contrast, unconventional layouts, heavy typography, raw energy',
  },
  everyman: {
    description: 'Relatable, honest, down-to-earth (IKEA, Target, Volkswagen)',
    visualTraits: 'Simple geometric shapes, primary colors, friendly rounded fonts, clear and unpretentious',
  },
  jester: {
    description: 'Playful, humorous, entertaining (M&M\'s, Old Spice, Mailchimp)',
    visualTraits: 'Bright colors, curved playful shapes, character-like marks, whimsical details, fun typography',
  },
  lover: {
    description: 'Passionate, elegant, sensual (Chanel, Victoria\'s Secret, Godiva)',
    visualTraits: 'Flowing curves, luxurious typography (serifs), rich warm colors, refined spacing, intimate scale',
  },
  innocent: {
    description: 'Pure, simple, optimistic (Coca-Cola, Dove, Whole Foods)',
    visualTraits: 'Clean shapes, bright positive colors, open white space, rounded gentle forms, warm welcoming feel',
  },
};

/**
 * Visual identity standards that the AI agent MUST follow during generation.
 * These are injected into every design prompt so the agent produces
 * standards-compliant output on the first attempt.
 */
const LOGO_VISUAL_IDENTITY_STANDARDS = `
## Visual Identity Standards (MUST follow)

### WCAG 2.1 Accessibility
- All text-on-background color pairs MUST have a contrast ratio ≥ 4.5:1 (WCAG AA)
- Decorative foreground-on-background pairs MUST have a contrast ratio ≥ 3:1
- Minimum font size: 10px for any visible text in the SVG
- Include a <title> element inside <svg> for screen readers (e.g. <title>Brand Name logo</title>)

### Clear Space & Safe Zone
- Maintain at least 10% padding (safe zone) between the logo mark and the SVG edges
- No design elements should touch or bleed to the canvas edge
- This ensures the logo remains legible when placed on any background

### Color Palette Rules
- Use a MAXIMUM of 4 unique colors (excluding black #000000 and white #ffffff)
- Choose colors using color theory: complementary, analogous, or triadic harmony
- Every color must serve a purpose (primary brand, accent, text, or background)

### Typography Rules
- Use a MAXIMUM of 2 font families in the logo
- Use system-ui, -apple-system, 'Segoe UI', sans-serif as fallback font stack
- Letter-spacing: use 1-3px for short text (≤3 chars), 0.5px for longer text
- Font weight: 700 for short text/initials, 600 for longer brand names

### Scalability (Apple HIG / Material Design 3)
- The logo MUST remain recognizable at 16x16px (favicon size)
- Avoid fine details, thin strokes (< 2px), or small text that vanishes at small sizes
- Use a square canvas (1:1 aspect ratio) for maximum platform compatibility
- Test mentally: would the key shape be identifiable as a 16x16 favicon?

### Composition & Grid
- Center the primary mark on the canvas
- Use balanced, symmetrical or intentionally asymmetrical composition
- Align elements to a visual grid (golden ratio 1.618 proportions are ideal)
- Ensure optical balance — visually center elements, not just mathematically

### SVG Technical Standards (W3C SVG)
- The SVG MUST be self-contained: NO external fonts, images, @import, or stylesheets
- Include xmlns="http://www.w3.org/2000/svg" on the <svg> element
- Include a viewBox="0 0 {width} {height}" attribute for responsive scaling
- Do NOT include <script> tags, event handlers, or onclick attributes
- Keep total SVG file size under 50KB
`.trim();

const PROFESSIONAL_DESIGN_METHODOLOGY = `
## Professional Design Methodology (Think Like a Top Agency)

### Symbol Semantics — Encode Meaning
- The logo mark MUST encode the brand's core value into the symbol
- Use visual metaphors: Amazon's A→Z arrow (= "everything"), FedEx hidden arrow (= speed), Tesla T (= motor)
- The mark should tell a story — not just be a decorative shape
- Ask: "What single concept does this brand represent?" and encode that visually

### Negative Space Mastery
- Consider using negative space to create a secondary meaning or hidden symbol
- Examples: FedEx (arrow between E and x), NBC (peacock between colored shapes), Carrefour (C in negative space)
- Even if you don't create a hidden symbol, use negative space intentionally for visual breathing room

### Construction Grid Methodology
- Build the logo on a mathematical grid using overlapping circles and golden ratio proportions
- Primary circle radius r1 = 1 unit, secondary r2 = r1 × 1.618, tertiary r3 = r2 × 1.618
- Use circle intersections to define curves and alignment points
- The grid ensures mathematical harmony — like Apple, Google, and Toyota logos

### Optical Centering (Not Mathematical)
- Visually center elements, which often differs from mathematical center
- Triangular/pointed shapes should be shifted slightly to appear centered
- Text baselines should be optically aligned, not just coordinate-aligned
- Test: cover half the logo — each half should feel balanced on its own

### Simplicity Test
- If you can't draw the logo from memory in 5 seconds, it's too complex
- The world's most iconic logos (Nike swoosh, Apple apple, Target bullseye) are single strokes
- Start with the simplest possible form, then add only what's necessary
`.trim();

const BRAND_KIT_STANDARDS = `
## Visual Identity Standards (MUST follow)

### Color Palette (WCAG 2.1 + Material Design 3)
- Primary color MUST have ≥ 3:1 contrast against white OR black
- All text colors MUST have ≥ 4.5:1 contrast against their intended background (WCAG AA)
- Include semantic colors: success (green), warning (amber/yellow), error (red), info (blue)
- Neutral scale MUST have at least 10 steps (50 through 900) as a smooth ramp
- Use color theory (complementary, analogous, triadic) — do NOT pick random colors
- Total brand palette: maximum 5 key colors (primary, secondary, accent + 2 optional)

### Typography (Material Design 3 Type Scale)
- Define at least heading + body font families
- Type scale MUST have at least 6 sizes: xs, sm, base, lg, xl, 2xl
- Heading and body fonts should have distinct visual character but harmonize together
- Choose web-safe system fonts or widely available Google Fonts
- Include font weights for each family (at minimum: regular 400, medium 500, bold 700)

### Spacing & Sizing (8pt Grid System)
- Base spacing unit should be 4px or 0.25rem
- Spacing scale should follow a consistent multiplier (4, 8, 12, 16, 24, 32, 48, 64)
- Border radius tokens should range from subtle (sm) to fully rounded (full/9999px)

### Logo Usage Guidelines (Brand Guidelines Standard)
- Specify minimum display size (e.g. 32px)
- Define clear space requirement (e.g. "1x the height of the logo mark")
- Include at least 3 "don'ts" (e.g. don't stretch, don't recolor, don't add shadows)
- These guidelines ensure consistent logo usage across all touchpoints

### Dark Mode Readiness
- Primary and secondary colors should be adaptable to dark backgrounds
- Consider providing both light and dark surface color recommendations
- Neutral scale must work in both light and dark contexts
`.trim();

const DESIGN_CRITIQUE_STANDARDS = `
## Standards to Evaluate Against

### WCAG 2.1
- Text contrast ratio ≥ 4.5:1 (AA), ideally ≥ 7:1 (AAA)
- Non-text element contrast ≥ 3:1
- <title> element present for screen readers

### Apple Human Interface Guidelines
- Logo recognizable at 16x16 and 1024x1024
- No fine details that vanish at small sizes
- Square format for app icon compatibility

### Material Design 3
- Consistent tonal palette usage
- Proper visual hierarchy through size and color weight
- Balanced whitespace and composition

### Brand Guidelines Best Practices
- Maximum 4 colors (excluding black/white)
- Maximum 2 font families
- 10% minimum clear space around logo mark
- Self-contained SVG (no external dependencies)
- File size under 50KB
`.trim();

const SVG_FORMAT_INSTRUCTIONS = `
## CRITICAL INSTRUCTIONS
- Do NOT use any tools. Do NOT read, write, or edit any files.
- Do NOT use editToolCall, readToolCall, or any other tool calls.
- Return ONLY the SVG code directly in your response text.
- Your entire response should be a single \`\`\`svg code fence containing the SVG.

## SVG Output Format
- Output ONLY valid SVG code inside a \`\`\`svg code fence
- No explanation text before or after the SVG fence — ONLY the code fence
`.trim();

/**
 * Build a prompt for AI-powered logo SVG generation.
 * Uses professional agency methodology: archetype → symbol semantics →
 * construction grid → negative space → technical compliance.
 */
export function buildLogoPrompt(context: WorkspaceContext, params: LogoPromptParams): string {
  const w = params.width ?? 200;
  const h = params.height ?? 200;
  const text = params.text ?? context.projectName;
  const style = params.style ?? 'modern minimalist';
  const industry = params.industry ?? context.industry;
  const mood = params.mood ?? 'professional';
  const complexity = params.complexity ?? 'icon+text';

  const sections: string[] = [];

  sections.push('# Logo Design Brief');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## Design Requirements');
  sections.push(`- Text/Brand name: "${text}"`);
  sections.push(`- Style: ${style}`);
  sections.push(`- Industry: ${industry}`);
  sections.push(`- Mood/Tone: ${mood}`);
  sections.push(`- Complexity: ${complexity}`);
  sections.push(`- Canvas size: ${w}x${h}px`);

  if (params.primary_color) {
    sections.push(`- Primary color: ${params.primary_color}`);
  }
  if (params.secondary_color) {
    sections.push(`- Secondary color: ${params.secondary_color}`);
  }
  if (context.existingColors.length && !params.primary_color) {
    sections.push(`- Consider using existing brand colors: ${context.existingColors.slice(0, 5).join(', ')}`);
  }

  // Brand archetype — strategic foundation
  if (params.archetype && BRAND_ARCHETYPES[params.archetype]) {
    const arch = BRAND_ARCHETYPES[params.archetype];
    sections.push('');
    sections.push('## Brand Archetype');
    sections.push(`- Archetype: **${params.archetype}** — ${arch.description}`);
    sections.push(`- Visual traits to embody: ${arch.visualTraits}`);
    sections.push('- The logo MUST visually communicate this archetype\'s personality');
  }

  // Font pairing — typography direction
  if (params.fontPairing) {
    sections.push('');
    sections.push('## Typography Direction');
    sections.push(`- Heading font: ${params.fontPairing.heading}`);
    sections.push(`- Body/secondary font: ${params.fontPairing.body}`);
    sections.push('- Use the heading font for the brand name text in the logo');
    sections.push('- Include font-family attribute with the specified font and sans-serif fallback');
  }

  // Competitive differentiation
  if (params.competitors?.length) {
    sections.push('');
    sections.push('## Competitive Differentiation');
    sections.push(`- This brand competes with: ${params.competitors.join(', ')}`);
    sections.push('- The logo MUST be distinctly different from these competitors');
    sections.push('- Research their visual style mentally and create something that stands apart');
    sections.push('- Differentiate through shape, color approach, or typographic style');
  }

  sections.push('');
  sections.push(PROFESSIONAL_DESIGN_METHODOLOGY);
  sections.push('');
  sections.push(LOGO_VISUAL_IDENTITY_STANDARDS);
  sections.push('');
  sections.push('## Design Direction');
  sections.push(`- Match the "${style}" aesthetic with "${mood}" feeling`);
  sections.push(`- Design for the "${industry}" industry`);
  sections.push('- Create a unique, memorable mark that embodies the brand');
  sections.push('- The mark should encode a meaningful concept about the brand — not just be a decorative shape');
  sections.push('- Consider using negative space or visual metaphors for sophistication');
  sections.push('');
  sections.push(SVG_FORMAT_INSTRUCTIONS);
  sections.push('');
  sections.push('Generate the logo SVG now. Output ONLY the SVG code in a ```svg code fence, no explanation.');

  return sections.join('\n');
}

/**
 * Build a prompt for generating a design rationale narrative.
 */
export function buildRationalePrompt(
  context: WorkspaceContext,
  svgContent: string,
  params: { archetype?: string; style?: string; industry?: string }
): string {
  const sections: string[] = [];

  sections.push('CRITICAL: Do NOT use any tools. Do NOT read, write, or edit any files. Return ONLY text in your response.');
  sections.push('');
  sections.push('# Design Rationale Request');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## The Logo');
  sections.push('```svg');
  sections.push(svgContent);
  sections.push('```');
  sections.push('');
  if (params.archetype && BRAND_ARCHETYPES[params.archetype]) {
    sections.push(`Brand archetype: ${params.archetype} — ${BRAND_ARCHETYPES[params.archetype].description}`);
  }
  if (params.style) sections.push(`Design style: ${params.style}`);
  if (params.industry) sections.push(`Industry: ${params.industry}`);
  sections.push('');
  sections.push('## Task');
  sections.push('Write a professional design rationale for this logo, like a presentation from a top design agency.');
  sections.push('');
  sections.push('## Output Format');
  sections.push('Output a JSON object in a ```json code fence with this exact structure:');
  sections.push('```json');
  sections.push(JSON.stringify({
    concept: 'One sentence: the core concept behind the mark',
    symbolMeaning: 'What the shape/symbol represents and why it was chosen',
    colorRationale: 'Why these specific colors were chosen — psychology and brand fit',
    typographyRationale: 'Why this font style was chosen and what it communicates',
    constructionNotes: 'How the logo was composed — grid, proportions, balance',
    applications: 'How the logo will work across different media (web, print, app icons)',
    brandFit: 'How the logo embodies the brand personality and speaks to the target audience',
  }, null, 2));
  sections.push('```');
  sections.push('');
  sections.push('Generate the rationale JSON now. Output ONLY the JSON in a ```json code fence, no explanation.');

  return sections.join('\n');
}

export { BRAND_ARCHETYPES };

/**
 * Build a prompt for iterative logo refinement.
 */
export function buildRefinementPrompt(
  context: WorkspaceContext,
  params: RefinementPromptParams
): string {
  const sections: string[] = [];

  sections.push('# Logo Refinement Request');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## Current Logo SVG');
  sections.push('```svg');
  sections.push(params.existingSvg);
  sections.push('```');
  sections.push('');
  sections.push('## Requested Changes');
  sections.push(params.feedback);
  sections.push('');
  sections.push('## Instructions');
  sections.push('- Modify the logo SVG based on the feedback above');
  sections.push('- Preserve the overall brand identity unless the feedback explicitly asks to change it');
  sections.push('- Maintain the same canvas dimensions unless resizing is requested');
  sections.push('- The refined logo MUST still comply with all visual identity standards below');
  sections.push('');
  sections.push(LOGO_VISUAL_IDENTITY_STANDARDS);
  sections.push('');
  sections.push(SVG_FORMAT_INSTRUCTIONS);
  sections.push('');
  sections.push('Generate the updated SVG now. Output ONLY the SVG code in a ```svg code fence, no explanation.');

  return sections.join('\n');
}

/**
 * Build a prompt for generating a complete brand kit (colors, typography, tokens).
 */
export function buildBrandKitPrompt(context: WorkspaceContext, params: BrandKitPromptParams): string {
  const industry = params.industry ?? context.industry;
  const tone = params.tone ?? 'professional';
  const audience = params.audience ?? 'general';

  const sections: string[] = [];

  sections.push('CRITICAL: Do NOT use any tools. Do NOT read, write, or edit any files. Return ONLY text in your response.');
  sections.push('');
  sections.push('# Brand Kit Generation Brief');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## Brand Requirements');
  sections.push(`- Industry: ${industry}`);
  sections.push(`- Tone: ${tone}`);
  sections.push(`- Target audience: ${audience}`);
  if (context.existingColors.length) {
    sections.push(`- Existing colors to consider: ${context.existingColors.join(', ')}`);
  }
  sections.push('');
  sections.push('## Output Format');
  sections.push('Output a single JSON object in a ```json code fence with this exact structure:');
  sections.push('```json');
  sections.push(JSON.stringify({
    palette: {
      primary: { hex: '#...', name: 'Primary Blue' },
      secondary: { hex: '#...', name: 'Secondary' },
      accent: { hex: '#...', name: 'Accent' },
      neutral: {
        50: '#...', 100: '#...', 200: '#...', 300: '#...', 400: '#...',
        500: '#...', 600: '#...', 700: '#...', 800: '#...', 900: '#...',
      },
      success: '#...', warning: '#...', error: '#...', info: '#...',
    },
    typography: {
      heading: { fontFamily: '...', weights: [400, 600, 700] },
      body: { fontFamily: '...', weights: [400, 500] },
      caption: { fontFamily: '...', weights: [400] },
      scale: { xs: '0.75rem', sm: '0.875rem', base: '1rem', lg: '1.125rem', xl: '1.25rem', '2xl': '1.5rem', '3xl': '1.875rem', '4xl': '2.25rem' },
    },
    spacing: { unit: '0.25rem', scale: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24] },
    borderRadius: { sm: '0.25rem', md: '0.5rem', lg: '0.75rem', xl: '1rem', full: '9999px' },
    logoUsage: {
      minSize: '32px',
      clearSpace: '1x height',
      donts: ['Do not stretch', 'Do not change colors', 'Do not add effects'],
    },
  }, null, 2));
  sections.push('```');
  sections.push('');
  sections.push(BRAND_KIT_STANDARDS);
  sections.push('');
  sections.push('## Additional Guidelines');
  sections.push(`- Match the "${tone}" tone for the "${industry}" industry`);
  sections.push('- All hex colors must be valid 6-digit hex codes (e.g. #2563eb, not #26e)');
  sections.push('');
  sections.push('Generate the brand kit JSON now. Output ONLY the JSON in a ```json code fence, no explanation.');

  return sections.join('\n');
}

/**
 * Build a prompt for generating a React/Tailwind UI component.
 */
export function buildUIComponentPrompt(
  context: WorkspaceContext,
  params: UIComponentPromptParams
): string {
  const framework = params.framework ?? context.framework;
  const cssFramework = params.cssFramework ?? context.cssFramework;

  const sections: string[] = [];

  sections.push('CRITICAL: Do NOT use any tools. Do NOT read, write, or edit any files. Return ONLY text in your response.');
  sections.push('');
  sections.push('# UI Component Generation Brief');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## Component Requirements');
  sections.push(`- Component type: ${params.componentType}`);
  sections.push(`- Framework: ${framework}`);
  sections.push(`- CSS framework: ${cssFramework}`);
  if (params.description) sections.push(`- Description: ${params.description}`);
  if (params.brandColors?.length) {
    sections.push(`- Brand colors: ${params.brandColors.join(', ')}`);
  }
  sections.push('');
  sections.push('## Output Format');
  sections.push('Output the component code in a single code fence:');
  if (framework === 'react' || framework === 'nextjs') {
    sections.push('- Use React with TypeScript (.tsx)');
    sections.push('- Export the component as a named export');
    sections.push('- Include proper TypeScript prop types');
    if (cssFramework === 'tailwind') {
      sections.push('- Use Tailwind CSS utility classes for styling');
    }
  } else if (framework === 'vue') {
    sections.push('- Use Vue 3 Composition API with <script setup lang="ts">');
    sections.push('- Include proper TypeScript prop definitions');
  } else {
    sections.push('- Use plain HTML with inline styles or CSS classes');
  }
  sections.push('');
  sections.push('## Design Guidelines');
  sections.push('- Follow modern UI/UX best practices');
  sections.push('- Ensure accessibility (ARIA labels, keyboard navigation, proper contrast)');
  sections.push('- Make the component responsive');
  sections.push('- Include hover/focus/active states');
  sections.push('- Use semantic HTML elements');
  sections.push('');
  sections.push(`Generate the ${params.componentType} component now. Output ONLY the code in a single code fence, no explanation.`);

  return sections.join('\n');
}

/**
 * Build a prompt for AI-powered design critique/review.
 */
export function buildDesignCritiquePrompt(
  context: WorkspaceContext,
  svgContent: string
): string {
  const sections: string[] = [];

  sections.push('CRITICAL: Do NOT use any tools. Do NOT read, write, or edit any files. Return ONLY text in your response.');
  sections.push('');
  sections.push('# Design Review Request');
  sections.push('');
  sections.push('## Project Context');
  sections.push(formatContextForPrompt(context));
  sections.push('');
  sections.push('## Design to Review');
  sections.push('```svg');
  sections.push(svgContent);
  sections.push('```');
  sections.push('');
  sections.push(DESIGN_CRITIQUE_STANDARDS);
  sections.push('');
  sections.push('## Review Criteria');
  sections.push('Evaluate the design against each standard above. Specifically check:');
  sections.push('1. **WCAG 2.1 Contrast** — Measure text contrast ratios. Flag any pair below 4.5:1 (AA)');
  sections.push('2. **Color Palette** — Count unique colors. Flag if > 4 (excluding black/white)');
  sections.push('3. **Typography** — Count font families. Flag if > 2. Check minimum font size ≥ 10px');
  sections.push('4. **Clear Space** — Is there ≥ 10% padding around the logo mark?');
  sections.push('5. **Scalability** — Would the logo be recognizable at 16x16px?');
  sections.push('6. **SVG Quality** — Has viewBox, xmlns, <title>? No scripts or external refs?');
  sections.push('7. **Composition** — Balanced layout, optical center alignment, grid harmony');
  sections.push('8. **Brand Fit** — Does it match the project industry and tone?');
  sections.push('');
  sections.push('## Output Format');
  sections.push('Output a JSON object in a ```json code fence:');
  sections.push('```json');
  sections.push(JSON.stringify({
    overallScore: 8,
    summary: '...',
    strengths: ['...'],
    improvements: ['...'],
    standardsCompliance: {
      wcag21: { pass: true, contrastRatios: { 'text-on-bg': 5.2 }, notes: '...' },
      colorPalette: { pass: true, uniqueColors: 3, notes: '...' },
      typography: { pass: true, fontFamilies: 1, minFontSize: 24, notes: '...' },
      clearSpace: { pass: true, estimatedPadding: '12%', notes: '...' },
      scalability: { pass: true, notes: '...' },
      svgQuality: { hasViewBox: true, hasXmlns: true, hasTitle: true, selfContained: true },
    },
    accessibility: { contrastPass: true, notes: '...' },
    suggestions: ['...'],
  }, null, 2));
  sections.push('```');
  sections.push('');
  sections.push('Provide the review JSON now. Output ONLY the JSON in a ```json code fence, no explanation.');

  return sections.join('\n');
}
