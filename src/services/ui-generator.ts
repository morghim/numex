/**
 * UI Component Generator: uses the agent runtime to generate
 * React/Tailwind (or Vue/HTML) UI components for a project.
 */

import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { buildUIComponentPrompt } from './design-prompts.js';
import type { UIComponentOutput } from './design.service.types.js';
import { logger } from '../utils/logger.js';

export interface UIGeneratorParams {
  componentType: string;
  framework?: string;
  cssFramework?: string;
  description?: string;
  brandColors?: string[];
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

/**
 * Extract code content from an LLM response.
 */
function extractCodeFromResponse(response: string): string | null {
  // Try fenced code blocks with any language tag
  const fencedPattern = /```(?:tsx?|jsx?|vue|svelte|html)\s*\n([\s\S]*?)```/i;
  const fencedMatch = response.match(fencedPattern);
  if (fencedMatch?.[1]) return fencedMatch[1].trim();

  // Try any fenced block
  const anyFencedPattern = /```[a-z]*\s*\n([\s\S]*?)```/i;
  const anyMatch = response.match(anyFencedPattern);
  if (anyMatch?.[1]) return anyMatch[1].trim();

  return null;
}

/**
 * Generate a UI component using the AI agent.
 */
export async function generateUIComponent(
  workspacePath: string,
  params: UIGeneratorParams
): Promise<UIComponentOutput> {
  const context = await collectWorkspaceContext(workspacePath);

  const prompt = buildUIComponentPrompt(context, {
    componentType: params.componentType,
    framework: params.framework,
    cssFramework: params.cssFramework,
    description: params.description,
    brandColors: params.brandColors,
  });

  const resolvedFramework = params.framework ?? context.framework ?? 'react';

  logger.info(`[UI Generator] Generating ${params.componentType} component (${resolvedFramework})`);

  const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
    stage: 'coding',
    timeout: AI_TIMEOUT,
    mode: 'plan',
  });

  const responseText = typeof response === 'string' ? response : response.text;
  const code = extractCodeFromResponse(responseText);

  if (!code) {
    throw new Error(`No code content found in agent response for ${params.componentType} component`);
  }

  const ext = EXTENSION_MAP[resolvedFramework] ?? '.tsx';
  const filename = `${capitalize(params.componentType)}${ext}`;

  logger.info(`[UI Generator] Successfully generated ${filename}`);
  return {
    componentType: params.componentType,
    framework: resolvedFramework,
    code,
    filename,
  };
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}
