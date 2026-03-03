/**
 * Design Service: file-based storage under workspace/.numex/designs/
 * No project DB; design_id-scoped CRUD with workspace validation.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { constants } from 'fs';
import type {
  DesignMetadata,
  DesignType,
  CreateDesignInput,
  UpdateDesignInput,
} from './design.service.types.js';
import { generateLogoSvg } from './logo-generator.js';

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
   * For type=logo, generates SVG artifact.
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
    const base = getDesignsDir(workspacePath);
    const designDir = getDesignDir(workspacePath, designId);
    await fs.mkdir(designDir, { recursive: true });

    const now = new Date().toISOString();
    const artifactPaths: string[] = [];
    const params: Record<string, unknown> = {};

    if (input.type === 'logo') {
      const svg = generateLogoSvg({
        text: input.text,
        shape: input.shape,
        primary_color: input.primary_color,
        secondary_color: input.secondary_color,
        width: input.width,
        height: input.height,
      });
      const logoPath = path.join(designDir, 'logo.svg');
      await fs.writeFile(logoPath, svg, 'utf-8');
      artifactPaths.push('logo.svg');
      params.text = input.text;
      params.shape = input.shape;
      params.primary_color = input.primary_color;
      params.secondary_color = input.secondary_color;
      params.width = input.width;
      params.height = input.height;
    }
    // type branding: Phase 2 (palette.json + favicon.ico)
    // type ui: metadata-only in v1

    const metadata: DesignMetadata = {
      id: designId,
      type: input.type,
      format: 'svg',
      artifactPaths,
      createdAt: now,
      updatedAt: now,
      params: Object.keys(params).length ? params : undefined,
    };
    const metaPath = path.join(designDir, METADATA_FILE);
    await fs.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');
    return metadata;
  }

  /**
   * Update design. If logo/branding params are provided, merge with existing and re-run generation.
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
    const shouldRegenerate =
      existing.type === 'logo' && hasLogoParams(patch as Record<string, unknown>);

    if (shouldRegenerate && existing.type === 'logo') {
      const svg = generateLogoSvg({
        text: mergedParams.text as string | undefined,
        shape: mergedParams.shape as 'circle' | 'square' | 'rounded' | undefined,
        primary_color: mergedParams.primary_color as string | undefined,
        secondary_color: mergedParams.secondary_color as string | undefined,
        width: mergedParams.width as number | undefined,
        height: mergedParams.height as number | undefined,
      });
      const logoPath = path.join(designDir, 'logo.svg');
      await fs.writeFile(logoPath, svg, 'utf-8');
    }

    const updated: DesignMetadata = {
      ...existing,
      updatedAt: new Date().toISOString(),
      params: Object.keys(mergedParams).length ? mergedParams : existing.params,
    };
    const metaPath = path.join(designDir, METADATA_FILE);
    await fs.writeFile(metaPath, JSON.stringify(updated, null, 2), 'utf-8');
    return updated;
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
