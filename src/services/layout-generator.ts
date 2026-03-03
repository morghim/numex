/**
 * Full Page Layout Generator: uses the agent runtime to generate
 * complete page layouts (landing pages, dashboards, auth, etc.).
 */

import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { formatContextForPrompt } from './design-context.service.js';
import { logger } from '../utils/logger.js';

export type LayoutType =
  | 'landing-page'
  | 'dashboard'
  | 'settings'
  | 'auth'
  | 'profile'
  | 'pricing'
  | 'blog'
  | '404';

export interface LayoutParams {
  layoutType: LayoutType;
  framework?: string;
  cssFramework?: string;
  description?: string;
  brandColors?: string[];
  includeHeader?: boolean;
  includeFooter?: boolean;
}

export interface LayoutResult {
  layoutType: string;
  framework: string;
  code: string;
  filename: string;
  sections: string[];
}

const AI_TIMEOUT = 3 * 60 * 1000;

const EXTENSION_MAP: Record<string, string> = {
  react: '.tsx',
  nextjs: '.tsx',
  vue: '.vue',
  svelte: '.svelte',
  html: '.html',
  unknown: '.tsx',
};

const LAYOUT_SECTIONS: Record<LayoutType, string[]> = {
  'landing-page': ['hero', 'features', 'testimonials', 'CTA', 'footer'],
  'dashboard': ['sidebar', 'header', 'main content area with stats cards', 'chart placeholder', 'recent activity'],
  'auth': ['centered card with login/signup form', 'social login buttons'],
  'settings': ['sidebar navigation', 'form sections'],
  'profile': ['avatar', 'info cards', 'activity feed'],
  'pricing': ['3-tier pricing cards', 'FAQ section'],
  'blog': ['post list', 'sidebar', 'pagination'],
  '404': ['centered error message with illustration', 'back button'],
};

function extractCodeFromResponse(response: string): string | null {
  const fencedPattern = /```(?:tsx?|jsx?|vue|svelte|html)\s*\n([\s\S]*?)```/i;
  const fencedMatch = response.match(fencedPattern);
  if (fencedMatch?.[1]) return fencedMatch[1].trim();

  const anyFencedPattern = /```[a-z]*\s*\n([\s\S]*?)```/i;
  const anyMatch = response.match(anyFencedPattern);
  if (anyMatch?.[1]) return anyMatch[1].trim();

  return null;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

export async function generateLayout(
  workspacePath: string,
  params: LayoutParams
): Promise<LayoutResult> {
  const context = await collectWorkspaceContext(workspacePath);

  const resolvedFramework = params.framework ?? context.framework ?? 'react';
  const resolvedCss = params.cssFramework ?? context.cssFramework ?? 'tailwind';
  const sections = LAYOUT_SECTIONS[params.layoutType];

  const lines: string[] = [];
  lines.push('# Full Page Layout Generation Brief');
  lines.push('');
  lines.push('## Project Context');
  lines.push(formatContextForPrompt(context));
  lines.push('');
  lines.push('## Layout Requirements');
  lines.push(`- Layout type: ${params.layoutType}`);
  lines.push(`- Framework: ${resolvedFramework}`);
  lines.push(`- CSS framework: ${resolvedCss}`);
  lines.push(`- Required sections: ${sections.join(', ')}`);
  if (params.description) lines.push(`- Description: ${params.description}`);
  if (params.brandColors?.length) {
    lines.push(`- Brand colors: ${params.brandColors.join(', ')}`);
  }
  if (params.includeHeader !== false) lines.push('- Include a responsive header/navbar');
  if (params.includeFooter !== false) lines.push('- Include a footer');
  lines.push('');
  lines.push('## Design Guidelines');
  lines.push('- Generate a complete, responsive page layout');
  lines.push('- Use semantic HTML elements');
  lines.push('- Ensure accessibility (ARIA labels, keyboard navigation, proper contrast)');
  lines.push('- Include hover/focus/active states where appropriate');
  lines.push('- Use modern UI/UX best practices');
  lines.push('');
  lines.push(`Generate the complete ${params.layoutType} page layout now. Output ONLY the code in a single code fence, no explanation.`);

  const prompt = lines.join('\n');

  logger.info(`[Layout Generator] Generating ${params.layoutType} layout (${resolvedFramework})`);

  const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
    stage: 'coding',
    timeout: AI_TIMEOUT,
    mode: 'plan',
  });

  const responseText = typeof response === 'string' ? response : response.text;
  const code = extractCodeFromResponse(responseText);

  if (!code) {
    throw new Error(`No code content found in agent response for ${params.layoutType} layout`);
  }

  const ext = EXTENSION_MAP[resolvedFramework] ?? '.tsx';
  const filename = `${capitalize(params.layoutType)}Page${ext}`;

  logger.info(`[Layout Generator] Successfully generated ${filename}`);

  return {
    layoutType: params.layoutType,
    framework: resolvedFramework,
    code,
    filename,
    sections,
  };
}
