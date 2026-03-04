import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { buildLogoPrompt } from './design-prompts.js';
import { processAgentSvgResponse } from '../utils/svg-validator.js';
import { generateLogoSvg } from './logo-generator.js';
import { logger } from '../utils/logger.js';

export interface VariationResult {
  variations: Array<{ index: number; svg: string; generatedBy: 'ai' | 'template' }>;
  total: number;
}

const TEMPLATE_SHAPES = ['circle', 'square', 'rounded'] as const;

const FALLBACK_COLORS = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706'];

async function generateAIVariation(
  workspacePath: string,
  params: {
    text?: string;
    style?: string;
    industry?: string;
    mood?: string;
    primary_color?: string;
    secondary_color?: string;
    width?: number;
    height?: number;
  },
  variationIndex: number,
  totalCount: number
): Promise<string> {
  const context = await collectWorkspaceContext(workspacePath, {
    industry: params.industry,
  });

  const basePrompt = buildLogoPrompt(context, {
    text: params.text,
    style: params.style,
    industry: params.industry,
    mood: params.mood,
    primary_color: params.primary_color,
    secondary_color: params.secondary_color,
    width: params.width,
    height: params.height,
  });

  const variationPrompt =
    basePrompt +
    `\n\n## Variation Instructions\n` +
    `This is Variation ${variationIndex + 1} of ${totalCount}. Make each variation distinct.\n` +
    `Vary the composition, icon style, or layout while keeping the same brand identity.`;

  const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(
    variationPrompt,
    workspacePath,
    { stage: 'coding', timeout: 120_000 }
  );

  const text = typeof response === 'string' ? response : response.text;
  return processAgentSvgResponse(text);
}

function generateTemplateVariation(
  params: {
    text?: string;
    primary_color?: string;
    secondary_color?: string;
    width?: number;
    height?: number;
  },
  variationIndex: number
): string {
  const shape = TEMPLATE_SHAPES[variationIndex % TEMPLATE_SHAPES.length];
  const color = params.primary_color ?? FALLBACK_COLORS[variationIndex % FALLBACK_COLORS.length];

  return generateLogoSvg({
    text: params.text,
    shape,
    primary_color: color,
    secondary_color: params.secondary_color,
    width: params.width,
    height: params.height,
  });
}

export async function generateLogoVariations(
  workspacePath: string,
  params: {
    text?: string;
    style?: string;
    industry?: string;
    mood?: string;
    count?: number;
    primary_color?: string;
    secondary_color?: string;
    width?: number;
    height?: number;
  },
  count?: number
): Promise<VariationResult> {
  const total = Math.min(count ?? params.count ?? 3, 5);
  const variations: VariationResult['variations'] = [];

  const promises = Array.from({ length: total }, async (_, i) => {
    try {
      const svg = await generateAIVariation(workspacePath, params, i, total);
      return { index: i, svg, generatedBy: 'ai' as const };
    } catch (err) {
      logger.warn(`AI variation ${i + 1} failed, falling back to template`, {
        error: err instanceof Error ? err.message : String(err),
      });
      const svg = generateTemplateVariation(params, i);
      return { index: i, svg, generatedBy: 'template' as const };
    }
  });

  const results = await Promise.allSettled(promises);

  for (const result of results) {
    if (result.status === 'fulfilled') {
      variations.push(result.value);
    }
  }

  if (variations.length === 0) {
    logger.warn('All AI calls failed, generating template-only variations');
    for (let i = 0; i < total; i++) {
      variations.push({
        index: i,
        svg: generateTemplateVariation(params, i),
        generatedBy: 'template',
      });
    }
  }

  variations.sort((a, b) => a.index - b.index);

  return { variations, total: variations.length };
}
