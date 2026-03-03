/**
 * Design Context Service: reads the workspace to gather project context
 * before generating designs. Provides industry, tech stack, existing colors,
 * brand assets, theme colors, manifest branding, and project description
 * to the AI design generators.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { scanBrandAssets, type BrandAsset, type BrandScanResult } from './brand-scanner.service.js';
import { extractTheme, type ThemeColor, type ManifestBranding, type ThemeExtractionResult } from './theme-extractor.service.js';

export interface WorkspaceContext {
  projectName: string;
  description: string;
  techStack: string[];
  cssFramework: 'tailwind' | 'css-modules' | 'plain' | 'unknown';
  framework: 'react' | 'vue' | 'nextjs' | 'svelte' | 'html' | 'unknown';
  existingColors: string[];
  existingDesigns: string[];
  industry: string;
  brandAssets: BrandAsset[];
  themeColors: ThemeColor[];
  manifestBranding: ManifestBranding;
}

const DEFAULT_CONTEXT: WorkspaceContext = {
  projectName: 'Project',
  description: '',
  techStack: [],
  cssFramework: 'unknown',
  framework: 'unknown',
  existingColors: [],
  existingDesigns: [],
  industry: 'technology',
  brandAssets: [],
  themeColors: [],
  manifestBranding: { existingFavicons: [] },
};

async function readJsonFile(filePath: string): Promise<any | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readTextFileHead(filePath: string, maxLines: number): Promise<string> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return raw.split('\n').slice(0, maxLines).join('\n');
  } catch {
    return '';
  }
}

function detectFramework(deps: Record<string, string>): WorkspaceContext['framework'] {
  if (deps['next'] || deps['next-auth']) return 'nextjs';
  if (deps['react'] || deps['react-dom']) return 'react';
  if (deps['vue']) return 'vue';
  if (deps['svelte'] || deps['@sveltejs/kit']) return 'svelte';
  return 'unknown';
}

function detectCssFramework(deps: Record<string, string>): WorkspaceContext['cssFramework'] {
  if (deps['tailwindcss']) return 'tailwind';
  if (deps['css-modules'] || deps['@css-modules/typescript-support']) return 'css-modules';
  return 'unknown';
}

function extractTechStack(deps: Record<string, string>): string[] {
  const stack: string[] = [];
  const interesting = [
    'react', 'vue', 'svelte', 'next', 'express', 'fastify', 'hono', 'koa',
    'tailwindcss', 'typescript', 'prisma', 'drizzle', 'mongoose',
    'postgresql', 'redis', 'graphql', '@trpc/server',
    'zustand', 'jotai', 'redux', '@tanstack/react-query',
    'vitest', 'jest', 'playwright', 'cypress',
  ];
  for (const pkg of interesting) {
    if (deps[pkg]) stack.push(pkg);
  }
  return stack;
}

/**
 * Extract hex color values from a tailwind config file.
 */
function extractColorsFromTailwindConfig(content: string): string[] {
  const colors: string[] = [];
  const hexPattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  let m: RegExpExecArray | null;
  while ((m = hexPattern.exec(content)) !== null) {
    if (!colors.includes(m[0])) colors.push(m[0]);
  }
  return colors.slice(0, 20);
}

/**
 * List existing design IDs from .numex/designs/.
 */
async function listExistingDesigns(workspacePath: string): Promise<string[]> {
  const designsDir = path.join(workspacePath, '.numex', 'designs');
  try {
    const entries = await fs.readdir(designsDir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}

/**
 * Collect context from the workspace for intelligent design generation.
 */
export async function collectWorkspaceContext(
  workspacePath: string,
  overrides?: Partial<WorkspaceContext>
): Promise<WorkspaceContext> {
  const ctx: WorkspaceContext = { ...DEFAULT_CONTEXT };

  // Read package.json
  const pkg = await readJsonFile(path.join(workspacePath, 'package.json'));
  if (pkg) {
    ctx.projectName = pkg.name || ctx.projectName;
    ctx.description = pkg.description || '';
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    ctx.framework = detectFramework(allDeps);
    ctx.cssFramework = detectCssFramework(allDeps);
    ctx.techStack = extractTechStack(allDeps);
  }

  // Read README head for description supplement
  if (!ctx.description) {
    const readme = await readTextFileHead(path.join(workspacePath, 'README.md'), 30);
    const firstParagraph = readme
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#') && !l.startsWith('!['))
      .slice(0, 3)
      .join(' ')
      .trim();
    if (firstParagraph) ctx.description = firstParagraph;
  }

  // Read tailwind config for existing colors
  const twPaths = [
    'tailwind.config.ts', 'tailwind.config.js', 'tailwind.config.mjs', 'tailwind.config.cjs',
  ];
  for (const tw of twPaths) {
    const content = await readTextFileHead(path.join(workspacePath, tw), 200);
    if (content) {
      ctx.existingColors = extractColorsFromTailwindConfig(content);
      if (ctx.cssFramework === 'unknown') ctx.cssFramework = 'tailwind';
      break;
    }
  }

  // List existing designs
  ctx.existingDesigns = await listExistingDesigns(workspacePath);

  // Scan for existing brand assets (logos, favicons, brand images)
  const brandScan = await scanBrandAssets(workspacePath);
  ctx.brandAssets = brandScan.assets;
  if (brandScan.dominantColors.length && ctx.existingColors.length === 0) {
    ctx.existingColors = brandScan.dominantColors;
  } else if (brandScan.dominantColors.length) {
    const merged = new Set([...ctx.existingColors, ...brandScan.dominantColors]);
    ctx.existingColors = Array.from(merged).slice(0, 20);
  }

  // Extract theme colors from CSS/SCSS/JS and manifest branding
  const themeResult = await extractTheme(workspacePath);
  ctx.themeColors = themeResult.colors;
  ctx.manifestBranding = themeResult.manifest;

  if (themeResult.colors.length) {
    const themeHexes = themeResult.colors.map((c) => c.value);
    const merged = new Set([...ctx.existingColors, ...themeHexes]);
    ctx.existingColors = Array.from(merged).slice(0, 20);
  }

  if (themeResult.manifest.appName && ctx.projectName === 'Project') {
    ctx.projectName = themeResult.manifest.appName;
  }

  // Apply overrides (user-provided industry, etc.)
  if (overrides) {
    if (overrides.industry) ctx.industry = overrides.industry;
    if (overrides.projectName) ctx.projectName = overrides.projectName;
    if (overrides.description) ctx.description = overrides.description;
    if (overrides.framework) ctx.framework = overrides.framework;
    if (overrides.cssFramework) ctx.cssFramework = overrides.cssFramework;
  }

  return ctx;
}

/**
 * Format workspace context as a text block for inclusion in prompts.
 */
export function formatContextForPrompt(ctx: WorkspaceContext): string {
  const lines: string[] = [
    `Project: ${ctx.projectName}`,
  ];
  if (ctx.description) lines.push(`Description: ${ctx.description}`);
  lines.push(`Industry: ${ctx.industry}`);
  if (ctx.techStack.length) lines.push(`Tech stack: ${ctx.techStack.join(', ')}`);
  if (ctx.framework !== 'unknown') lines.push(`Framework: ${ctx.framework}`);
  if (ctx.cssFramework !== 'unknown') lines.push(`CSS framework: ${ctx.cssFramework}`);
  if (ctx.existingColors.length) lines.push(`Existing brand colors: ${ctx.existingColors.join(', ')}`);
  if (ctx.existingDesigns.length) lines.push(`Existing designs: ${ctx.existingDesigns.join(', ')}`);
  if (ctx.brandAssets?.length) {
    const assetList = ctx.brandAssets
      .slice(0, 5)
      .map((a) => `${a.relativePath} (${a.format}${a.colors.length ? ', colors: ' + a.colors.slice(0, 3).join(', ') : ''})`)
      .join('; ');
    lines.push(`Existing brand assets: ${assetList}`);
  }
  if (ctx.themeColors?.length) {
    const themeList = ctx.themeColors
      .slice(0, 8)
      .map((c) => `${c.name}: ${c.value}`)
      .join(', ');
    lines.push(`Theme colors: ${themeList}`);
  }
  if (ctx.manifestBranding?.themeColor) {
    lines.push(`Manifest theme-color: ${ctx.manifestBranding.themeColor}`);
  }
  return lines.join('\n');
}
