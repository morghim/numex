/**
 * Design Service: file-based storage under workspace/.numex/designs/
 * No project DB; design_id-scoped CRUD with workspace validation.
 * v2: routes between template (fast/offline) and AI generation.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { constants } from 'fs';
import type {
  DesignMetadata,
  DesignType,
  DesignFormat,
  CreateDesignInput,
  UpdateDesignInput,
  BrandKitOutput,
  DesignReviewOutput,
  UIComponentOutput,
} from './design.service.types.js';
import { generateLogoSvg } from './logo-generator.js';
import { generateAILogo, refineAILogo } from './ai-logo-generator.js';
import { generateBrandKit, brandKitToCSS, brandKitToTailwindTheme } from './brand-generator.js';
import { generateUIComponent } from './ui-generator.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { buildDesignCritiquePrompt } from './design-prompts.js';
import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { logger } from '../utils/logger.js';

const DESIGNS_DIR = '.numex/designs';
const METADATA_FILE = 'metadata.json';

function getDesignsDir(workspacePath: string): string {
  return path.join(workspacePath, DESIGNS_DIR);
}

function getDesignDir(workspacePath: string, designId: string): string {
  return path.join(getDesignsDir(workspacePath), designId);
}

/**
 * Ensure workspace directory exists and is writable. Throw clear error otherwise.
 */
export async function ensureWorkspaceValid(workspacePath: string): Promise<void> {
  try {
    await fs.access(workspacePath, constants.R_OK | constants.W_OK);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Workspace path does not exist or is not writable: ${workspacePath}. ${msg}`
    );
  }
}

function generateDesignId(): string {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 8);
  return `design-${t}-${r}`;
}

function isLogoParamKey(key: string): boolean {
  return [
    'text',
    'shape',
    'primary_color',
    'secondary_color',
    'width',
    'height',
  ].includes(key);
}

function hasLogoParams(params: Record<string, unknown>): boolean {
  return Object.keys(params).some(isLogoParamKey);
}

/**
 * Determine whether AI generation should be used based on input params.
 */
function shouldUseAI(input: CreateDesignInput | UpdateDesignInput): boolean {
  if ('use_ai' in input && input.use_ai !== undefined) return input.use_ai as boolean;
  return !!(input.style || input.industry || input.mood || input.complexity);
}

export class DesignService {
  /**
   * List designs; optional filter by type and limit.
   */
  async list(
    workspacePath: string,
    type?: DesignType,
    limit: number = 50
  ): Promise<DesignMetadata[]> {
    await ensureWorkspaceValid(workspacePath);
    const base = getDesignsDir(workspacePath);
    try {
      await fs.mkdir(base, { recursive: true });
    } catch {
      // already exists
    }
    const entries = await fs.readdir(base, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory());
    const results: DesignMetadata[] = [];
    for (const d of dirs) {
      const metaPath = path.join(base, d.name, METADATA_FILE);
      try {
        const raw = await fs.readFile(metaPath, 'utf-8');
        const meta = JSON.parse(raw) as DesignMetadata;
        if (type && meta.type !== type) continue;
        results.push(meta);
      } catch {
        // skip invalid entries
      }
    }
    results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return results.slice(0, limit);
  }

  /**
   * Get a single design by id.
   */
  async get(workspacePath: string, designId: string): Promise<DesignMetadata | null> {
    await ensureWorkspaceValid(workspacePath);
    const metaPath = path.join(getDesignDir(workspacePath, designId), METADATA_FILE);
    try {
      const raw = await fs.readFile(metaPath, 'utf-8');
      return JSON.parse(raw) as DesignMetadata;
    } catch {
      return null;
    }
  }

  /**
   * Create a design. If id is provided and already exists, throws.
   * Routes between template and AI generation based on params.
   */
  async create(workspacePath: string, input: CreateDesignInput): Promise<DesignMetadata> {
    await ensureWorkspaceValid(workspacePath);
    const designId = input.id ?? generateDesignId();
    if (input.id) {
      const existing = await this.get(workspacePath, input.id);
      if (existing) {
        throw new Error(`Design id already exists: ${input.id}. Do not overwrite.`);
      }
    }
    const designDir = getDesignDir(workspacePath, designId);
    await fs.mkdir(designDir, { recursive: true });

    const now = new Date().toISOString();
    const artifactPaths: string[] = [];
    const params: Record<string, unknown> = {};
    let format: DesignFormat = 'svg';
    let generatedBy: 'ai' | 'template' = 'template';

    if (input.type === 'logo') {
      const useAI = shouldUseAI(input);

      const context = await collectWorkspaceContext(workspacePath, {
        industry: input.industry,
      });
      const resolvedText = input.text || context.projectName || 'Logo';
      const resolvedColor = input.primary_color || context.existingColors[0] || '#2563eb';
      const resolvedSecondary = input.secondary_color || '#ffffff';

      if (useAI) {
        const result = await generateAILogo(workspacePath, {
          text: resolvedText,
          style: input.style,
          industry: input.industry,
          mood: input.mood,
          complexity: input.complexity,
          primary_color: resolvedColor,
          secondary_color: resolvedSecondary,
          width: input.width,
          height: input.height,
          archetype: input.archetype as string | undefined,
          competitors: input.competitors as string[] | undefined,
          fontPairing: input.fontPairing as { heading: string; body: string } | undefined,
        }, context);
        await fs.writeFile(path.join(designDir, 'logo.svg'), result.svg, 'utf-8');
        artifactPaths.push('logo.svg');
        generatedBy = result.generatedBy;
        params.style = input.style;
        params.industry = input.industry;
        params.mood = input.mood;
        params.complexity = input.complexity;
      } else {
        const svg = generateLogoSvg({
          text: resolvedText,
          shape: input.shape,
          primary_color: resolvedColor,
          secondary_color: resolvedSecondary,
          width: input.width,
          height: input.height,
          style: 'gradient',
        });
        await fs.writeFile(path.join(designDir, 'logo.svg'), svg, 'utf-8');
        artifactPaths.push('logo.svg');
      }

      params.text = resolvedText;
      params.shape = input.shape ?? 'circle';
      params.primary_color = resolvedColor;
      params.secondary_color = resolvedSecondary;
      params.width = input.width ?? 200;
      params.height = input.height ?? 200;
      params.use_ai = useAI;
      if (input.archetype) params.archetype = input.archetype;
      if (input.competitors) params.competitors = input.competitors;
      if (input.fontPairing) params.fontPairing = input.fontPairing;
    } else if (input.type === 'branding') {
      const brandKit = await generateBrandKit(workspacePath, {
        industry: input.industry,
        tone: input.tone,
        audience: input.audience,
      });

      await fs.writeFile(
        path.join(designDir, 'brand-kit.json'),
        JSON.stringify(brandKit, null, 2),
        'utf-8'
      );
      artifactPaths.push('brand-kit.json');

      const css = brandKitToCSS(brandKit);
      await fs.writeFile(path.join(designDir, 'design-tokens.css'), css, 'utf-8');
      artifactPaths.push('design-tokens.css');

      const tw = brandKitToTailwindTheme(brandKit);
      await fs.writeFile(path.join(designDir, 'tailwind.theme.js'), tw, 'utf-8');
      artifactPaths.push('tailwind.theme.js');

      format = 'json';
      generatedBy = 'ai';
      params.industry = input.industry;
      params.tone = input.tone;
      params.audience = input.audience;
    } else if (input.type === 'ui') {
      if (input.component_type) {
        const comp = await generateUIComponent(workspacePath, {
          componentType: input.component_type,
          framework: input.framework,
          cssFramework: input.css_framework,
          description: input.component_description,
        });

        const compDir = path.join(designDir, 'components');
        await fs.mkdir(compDir, { recursive: true });
        await fs.writeFile(path.join(compDir, comp.filename), comp.code, 'utf-8');
        artifactPaths.push(`components/${comp.filename}`);
        generatedBy = 'ai';
        params.component_type = input.component_type;
        params.framework = comp.framework;
      }
      // metadata-only is still valid for ui type without component_type
    }

    const metadata: DesignMetadata = {
      id: designId,
      type: input.type,
      format,
      artifactPaths,
      createdAt: now,
      updatedAt: now,
      params: Object.keys(params).length ? params : undefined,
      generatedBy,
    };
    const metaPath = path.join(designDir, METADATA_FILE);
    await fs.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');
    return metadata;
  }

  /**
   * Update design. If logo/branding params are provided, merge with existing and re-run generation.
   * Supports AI refinement via the `feedback` field.
   */
  async update(
    workspacePath: string,
    designId: string,
    patch: UpdateDesignInput
  ): Promise<DesignMetadata | null> {
    await ensureWorkspaceValid(workspacePath);
    const existing = await this.get(workspacePath, designId);
    if (!existing) return null;

    const designDir = getDesignDir(workspacePath, designId);
    const mergedParams = { ...(existing.params ?? {}), ...patch };
    let generatedBy = existing.generatedBy ?? 'template';

    // AI refinement via feedback
    if (patch.feedback && existing.type === 'logo') {
      const logoPath = path.join(designDir, 'logo.svg');
      let existingSvg = '';
      try {
        existingSvg = await fs.readFile(logoPath, 'utf-8');
      } catch {
        // no existing SVG to refine
      }

      if (existingSvg) {
        const result = await refineAILogo(workspacePath, existingSvg, patch.feedback);
        await fs.writeFile(logoPath, result.svg, 'utf-8');
        generatedBy = result.generatedBy;
      }
    } else if (existing.type === 'logo' && hasLogoParams(patch as Record<string, unknown>)) {
      const useAI = shouldUseAI(patch) || existing.generatedBy === 'ai';

      if (useAI) {
        const result = await generateAILogo(workspacePath, {
          text: mergedParams.text as string | undefined,
          style: mergedParams.style as string | undefined,
          industry: mergedParams.industry as string | undefined,
          mood: mergedParams.mood as string | undefined,
          complexity: mergedParams.complexity as string | undefined,
          primary_color: mergedParams.primary_color as string | undefined,
          secondary_color: mergedParams.secondary_color as string | undefined,
          width: mergedParams.width as number | undefined,
          height: mergedParams.height as number | undefined,
          archetype: mergedParams.archetype as string | undefined,
          competitors: mergedParams.competitors as string[] | undefined,
          fontPairing: mergedParams.fontPairing as { heading: string; body: string } | undefined,
        });
        await fs.writeFile(path.join(designDir, 'logo.svg'), result.svg, 'utf-8');
        generatedBy = result.generatedBy;
      } else {
        const svg = generateLogoSvg({
          text: mergedParams.text as string | undefined,
          shape: mergedParams.shape as 'circle' | 'square' | 'rounded' | undefined,
          primary_color: mergedParams.primary_color as string | undefined,
          secondary_color: mergedParams.secondary_color as string | undefined,
          width: mergedParams.width as number | undefined,
          height: mergedParams.height as number | undefined,
        });
        await fs.writeFile(path.join(designDir, 'logo.svg'), svg, 'utf-8');
      }
    }

    const updated: DesignMetadata = {
      ...existing,
      updatedAt: new Date().toISOString(),
      params: Object.keys(mergedParams).length ? mergedParams : existing.params,
      generatedBy,
    };
    const metaPath = path.join(designDir, METADATA_FILE);
    await fs.writeFile(metaPath, JSON.stringify(updated, null, 2), 'utf-8');
    return updated;
  }

  /**
   * AI-powered design critique: reads the design's SVG and returns structured feedback.
   */
  async review(workspacePath: string, designId: string): Promise<DesignReviewOutput> {
    await ensureWorkspaceValid(workspacePath);
    const existing = await this.get(workspacePath, designId);
    if (!existing) throw new Error(`Design not found: ${designId}`);

    const designDir = getDesignDir(workspacePath, designId);

    // Find the SVG artifact
    const svgFile = existing.artifactPaths.find((p) => p.endsWith('.svg'));
    if (!svgFile) throw new Error(`Design ${designId} has no SVG artifact to review`);

    const svgContent = await fs.readFile(path.join(designDir, svgFile), 'utf-8');
    const context = await collectWorkspaceContext(workspacePath);
    const prompt = buildDesignCritiquePrompt(context, svgContent);

    logger.info(`[Design Review] Reviewing design ${designId}`);

    const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
      stage: 'review',
      timeout: 2 * 60 * 1000,
      mode: 'ask',
    });

    const responseText = typeof response === 'string' ? response : response.text;
    const jsonMatch = responseText.match(/```(?:json)?\s*\n([\s\S]*?)```/i);
    const jsonStr = jsonMatch?.[1]?.trim() ?? responseText.trim();

    return JSON.parse(jsonStr) as DesignReviewOutput;
  }

  /**
   * Delete design: remove metadata and all artifact files. Idempotent.
   */
  async delete(workspacePath: string, designId: string): Promise<{ deleted: string }> {
    await ensureWorkspaceValid(workspacePath);
    const designDir = getDesignDir(workspacePath, designId);
    try {
      await fs.rm(designDir, { recursive: true });
    } catch {
      // idempotent: already missing is success
    }
    return { deleted: designId };
  }
}

export const designService = new DesignService();
