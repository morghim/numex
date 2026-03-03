/**
 * AI Logo Generator: uses the Cursor/opencode agent runtime to generate
 * professional SVG logos via LLM. Falls back to the template generator
 * when the agent is unavailable.
 */

import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { buildLogoPrompt, buildRefinementPrompt } from './design-prompts.js';
import type { LogoPromptParams, RefinementPromptParams } from './design-prompts.js';
import { processAgentSvgResponse } from '../utils/svg-validator.js';
import { generateLogoSvg } from './logo-generator.js';
import { logger } from '../utils/logger.js';

export interface AILogoParams {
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

export interface AILogoResult {
  svg: string;
  generatedBy: 'ai' | 'template';
}

const AI_TIMEOUT = 3 * 60 * 1000; // 3 minutes

/**
 * Generate a professional logo SVG using the AI agent.
 * Falls back to the deterministic template generator on failure.
 */
export async function generateAILogo(
  workspacePath: string,
  params: AILogoParams
): Promise<AILogoResult> {
  const context = await collectWorkspaceContext(workspacePath, {
    industry: params.industry,
  });

  const resolvedText = params.text || context.projectName || 'Logo';
  const resolvedColor = params.primary_color || context.existingColors[0] || '#2563eb';
  const resolvedSecondary = params.secondary_color || '#ffffff';

  try {
    const promptParams: LogoPromptParams = {
      text: resolvedText,
      style: params.style,
      industry: params.industry || context.industry,
      mood: params.mood,
      complexity: params.complexity,
      primary_color: resolvedColor,
      secondary_color: resolvedSecondary,
      width: params.width,
      height: params.height,
    };

    const prompt = buildLogoPrompt(context, promptParams);
    logger.info(`[AI Logo] Generating logo for "${resolvedText}" (style: ${params.style ?? 'modern minimalist'})`);

    const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
      stage: 'coding',
      timeout: AI_TIMEOUT,
      mode: 'plan',
    });

    const responseText = typeof response === 'string' ? response : response.text;
    const svg = processAgentSvgResponse(responseText);

    logger.info('[AI Logo] Successfully generated AI logo');
    return { svg, generatedBy: 'ai' };
  } catch (error: any) {
    logger.warn(`[AI Logo] AI generation failed, falling back to template: ${error.message}`);
    const svg = generateLogoSvg({
      text: resolvedText,
      shape: 'rounded',
      primary_color: resolvedColor,
      secondary_color: resolvedSecondary,
      width: params.width,
      height: params.height,
      style: 'gradient',
    });
    return { svg, generatedBy: 'template' };
  }
}

/**
 * Refine an existing logo SVG based on textual feedback.
 * Falls back to returning the original SVG on failure.
 */
export async function refineAILogo(
  workspacePath: string,
  existingSvg: string,
  feedback: string
): Promise<AILogoResult> {
  try {
    const context = await collectWorkspaceContext(workspacePath);

    const refinementParams: RefinementPromptParams = {
      feedback,
      existingSvg,
    };

    const prompt = buildRefinementPrompt(context, refinementParams);
    logger.info(`[AI Logo] Refining logo with feedback: "${feedback.substring(0, 80)}..."`);

    const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
      stage: 'coding',
      timeout: AI_TIMEOUT,
      mode: 'plan',
    });

    const responseText = typeof response === 'string' ? response : response.text;
    const svg = processAgentSvgResponse(responseText);

    logger.info('[AI Logo] Successfully refined logo');
    return { svg, generatedBy: 'ai' };
  } catch (error: any) {
    logger.warn(`[AI Logo] Refinement failed, returning original: ${error.message}`);
    return { svg: existingSvg, generatedBy: 'template' };
  }
}
