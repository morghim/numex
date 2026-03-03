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

const SVG_FORMAT_INSTRUCTIONS = `
## CRITICAL INSTRUCTIONS
- Do NOT use any tools. Do NOT read, write, or edit any files.
- Do NOT use editToolCall, readToolCall, or any other tool calls.
- Return ONLY the SVG code directly in your response text.
- Your entire response should be a single \`\`\`svg code fence containing the SVG.

## SVG Output Requirements
- Output ONLY valid SVG code inside a \`\`\`svg code fence
- The SVG must be self-contained: no external fonts, images, or stylesheets
- Include xmlns="http://www.w3.org/2000/svg" on the <svg> element
- Include a viewBox attribute
- Use inline styles or SVG attributes for styling (no <style> blocks with @import)
- Do NOT include <script> tags or event handlers
- Use system-ui, sans-serif as fallback font-family
- Keep file size reasonable (under 50KB)
- No explanation text before or after the SVG fence — ONLY the code fence
`.trim();

/**
 * Build a prompt for AI-powered logo SVG generation.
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

  sections.push('');
  sections.push('## Design Guidelines');
  sections.push('- Create a unique, professional, and memorable logo');
  sections.push('- The logo should work at small sizes (favicon) and large sizes (print)');
  sections.push('- Use clean geometric shapes and balanced composition');
  sections.push('- Typography should be legible and complement the icon');
  sections.push(`- Match the "${style}" aesthetic with "${mood}" feeling`);
  sections.push(`- Design for the "${industry}" industry`);
  sections.push('');
  sections.push(SVG_FORMAT_INSTRUCTIONS);
  sections.push('');
  sections.push('Generate the logo SVG now. Output ONLY the SVG code in a ```svg code fence, no explanation.');

  return sections.join('\n');
}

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
  sections.push('## Guidelines');
  sections.push('- Use color theory (complementary, analogous, or triadic) for palette harmony');
  sections.push('- Choose web-safe, system-available fonts or popular Google Fonts');
  sections.push(`- Match the "${tone}" tone for the "${industry}" industry`);
  sections.push('- Neutral scale should be a proper gray ramp from light to dark');
  sections.push('- All hex colors must be valid 6-digit hex codes');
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
  sections.push('## Review Criteria');
  sections.push('Evaluate the design on:');
  sections.push('1. **Visual hierarchy** — Is the most important element prominent?');
  sections.push('2. **Color harmony** — Do the colors work well together? Sufficient contrast?');
  sections.push('3. **Typography** — Is text legible? Appropriate font choices?');
  sections.push('4. **Balance & composition** — Is the layout well-balanced?');
  sections.push('5. **Scalability** — Will it work at small (16px) and large (512px) sizes?');
  sections.push('6. **Brand fit** — Does it match the project industry and tone?');
  sections.push('7. **Accessibility** — Color contrast meets WCAG AA?');
  sections.push('');
  sections.push('## Output Format');
  sections.push('Output a JSON object in a ```json code fence:');
  sections.push('```json');
  sections.push(JSON.stringify({
    overallScore: 8,
    summary: '...',
    strengths: ['...'],
    improvements: ['...'],
    accessibility: { contrastPass: true, notes: '...' },
    suggestions: ['...'],
  }, null, 2));
  sections.push('```');
  sections.push('');
  sections.push('Provide the review JSON now. Output ONLY the JSON in a ```json code fence, no explanation.');

  return sections.join('\n');
}
