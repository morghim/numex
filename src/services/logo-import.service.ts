/**
 * Logo Import Service: imports an existing raster logo (PNG/JPG/WebP),
 * analyzes its colors and dimensions, converts it to SVG via AI agent,
 * validates the result, and provides enhancement suggestions.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { processAgentSvgResponse } from '../utils/svg-validator.js';
import { validateLogo } from './brand-validation.service.js';
import type { ValidationReport } from './brand-validation.service.js';
import { logger } from '../utils/logger.js';

export interface ImageAnalysis {
  filePath: string;
  format: string;
  width: number;
  height: number;
  dominantColors: string[];
  hasTransparency: boolean;
  sizeBytes: number;
  isAlreadySvg: boolean;
}

export interface ImportResult {
  svg: string;
  analysis: ImageAnalysis;
  validation: ValidationReport;
  suggestions: string[];
  generatedBy: 'ai' | 'passthrough';
}

const AI_TIMEOUT = 3 * 60 * 1000;

const SUPPORTED_FORMATS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Analyze an image file: dimensions, colors, format, transparency.
 */
export async function analyzeImage(filePath: string): Promise<ImageAnalysis> {
  const ext = path.extname(filePath).toLowerCase();
  if (!SUPPORTED_FORMATS.has(ext)) {
    throw new Error(`Unsupported format: ${ext}. Supported: ${[...SUPPORTED_FORMATS].join(', ')}`);
  }

  const stat = await fs.stat(filePath);
  const isAlreadySvg = ext === '.svg';

  if (isAlreadySvg) {
    const content = await fs.readFile(filePath, 'utf-8');
    const wMatch = content.match(/width=["'](\d+)/);
    const hMatch = content.match(/height=["'](\d+)/);
    const vbMatch = content.match(/viewBox=["'][^"']*?(\d+)\s+(\d+)["']/);

    const width = wMatch ? parseInt(wMatch[1]) : (vbMatch ? parseInt(vbMatch[1]) : 200);
    const height = hMatch ? parseInt(hMatch[1]) : (vbMatch ? parseInt(vbMatch[2]) : 200);

    const colors = extractColorsFromContent(content);

    return {
      filePath,
      format: 'svg',
      width,
      height,
      dominantColors: colors,
      hasTransparency: true,
      sizeBytes: stat.size,
      isAlreadySvg: true,
    };
  }

  // Raster image analysis using sharp
  const sharp = await loadSharp();
  const image = sharp(filePath);
  const metadata = await image.metadata();
  const stats = await image.stats();

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const hasTransparency = metadata.hasAlpha ?? false;

  const dominantColors: string[] = [];
  if (stats.dominant) {
    dominantColors.push(rgbToHex(stats.dominant.r, stats.dominant.g, stats.dominant.b));
  }

  // Extract per-channel mean colors to get a richer palette
  if (stats.channels.length >= 3) {
    const r = Math.round(stats.channels[0].mean);
    const g = Math.round(stats.channels[1].mean);
    const b = Math.round(stats.channels[2].mean);
    const meanHex = rgbToHex(r, g, b);
    if (!dominantColors.includes(meanHex)) {
      dominantColors.push(meanHex);
    }
  }

  return {
    filePath,
    format: ext.replace('.', ''),
    width,
    height,
    dominantColors,
    hasTransparency,
    sizeBytes: stat.size,
    isAlreadySvg: false,
  };
}

function extractColorsFromContent(content: string): string[] {
  const colors = new Set<string>();
  const hexPattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  let m: RegExpExecArray | null;
  while ((m = hexPattern.exec(content)) !== null) {
    let hex = m[0].toLowerCase();
    if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    if (hex !== '#000000' && hex !== '#ffffff') colors.add(hex);
  }
  return Array.from(colors).slice(0, 8);
}

async function loadSharp(): Promise<any> {
  try {
    return (await import('sharp')).default;
  } catch {
    throw new Error('Logo import requires sharp. Install it: npm install sharp');
  }
}

/**
 * Build a prompt for the AI agent to recreate a raster logo as SVG.
 */
function buildImportPrompt(analysis: ImageAnalysis, brandName: string, industry: string): string {
  const colorList = analysis.dominantColors.length
    ? analysis.dominantColors.join(', ')
    : '#2563eb';

  return `# Logo Recreation Brief

## CRITICAL INSTRUCTIONS
- Do NOT use any tools. Do NOT read, write, or edit any files.
- Return ONLY the SVG code directly in your response text.
- Your entire response should be a single \`\`\`svg code fence containing the SVG.

## Task
Recreate the described logo as a clean, professional SVG.
This is NOT a pixel-perfect trace — create a polished, scalable vector version.

## Original Logo Description
- Brand name: "${brandName}"
- Industry: ${industry}
- Original dimensions: ${analysis.width}x${analysis.height}px
- Original format: ${analysis.format}
- Dominant colors: ${colorList}
- Has transparency: ${analysis.hasTransparency ? 'yes' : 'no'}

## Visual Identity Standards (MUST follow)

### WCAG 2.1 Accessibility
- All text-on-background color pairs MUST have contrast ratio >= 4.5:1 (WCAG AA)
- Include a <title> element inside <svg> for screen readers
- Minimum font size: 10px

### Clear Space & Safe Zone
- Maintain at least 10% padding around the logo mark
- No elements should touch the canvas edge

### Color Rules
- Use the dominant colors from the original: ${colorList}
- Maximum 4 unique colors (excluding black/white)

### Typography
- Maximum 2 font families
- Use system-ui, -apple-system, sans-serif as fallback

### Technical Requirements
- Include xmlns="http://www.w3.org/2000/svg"
- Include viewBox="0 0 200 200"
- Self-contained: no external fonts, images, or stylesheets
- No <script> tags or event handlers
- Keep file size under 50KB
- Use a 200x200 square canvas

## Design Direction
- Recreate the logo as a clean vector with the brand name "${brandName}"
- Preserve the color scheme from the original
- Make it work at 16x16 (favicon) and 512x512 (app icon)
- Use clean geometric shapes and balanced composition

## SVG Output Format
- Output ONLY valid SVG code inside a \`\`\`svg code fence
- No explanation text before or after — ONLY the code fence
`;
}

/**
 * Generate enhancement suggestions based on image analysis and validation.
 */
export function generateSuggestions(analysis: ImageAnalysis, validation: ValidationReport): string[] {
  const suggestions: string[] = [];

  if (!analysis.isAlreadySvg) {
    suggestions.push('Original was a raster image — the SVG recreation is scalable and resolution-independent');
  }

  if (analysis.width !== analysis.height) {
    suggestions.push(`Original was ${analysis.width}x${analysis.height} (not square) — consider a square version for app icons`);
  }

  if (analysis.sizeBytes > 100 * 1024) {
    suggestions.push(`Original was ${Math.round(analysis.sizeBytes / 1024)}KB — SVG version is much smaller and loads faster`);
  }

  if (analysis.dominantColors.length <= 1) {
    suggestions.push('Consider adding a secondary accent color for visual depth');
  }

  if (analysis.dominantColors.length > 4) {
    suggestions.push('Original uses many colors — consider simplifying to 2-4 for a cleaner brand identity');
  }

  for (const issue of validation.issues) {
    if (issue.suggestion) {
      suggestions.push(issue.suggestion);
    }
  }

  if (validation.score < 80) {
    suggestions.push('Run `design refine <id> --feedback "..."` to improve the logo with AI');
  }

  if (!analysis.hasTransparency && !analysis.isAlreadySvg) {
    suggestions.push('Original had no transparency — SVG version supports transparent backgrounds');
  }

  return [...new Set(suggestions)];
}

/**
 * Import an existing logo image: analyze it, convert to SVG via AI, validate, and suggest improvements.
 */
export async function importLogo(
  workspacePath: string,
  imagePath: string
): Promise<ImportResult> {
  const resolvedPath = path.isAbsolute(imagePath)
    ? imagePath
    : path.resolve(workspacePath, imagePath);

  // Verify the file exists
  try {
    await fs.access(resolvedPath);
  } catch {
    throw new Error(`File not found: ${resolvedPath}`);
  }

  logger.info(`[Logo Import] Analyzing image: ${resolvedPath}`);
  const analysis = await analyzeImage(resolvedPath);

  // If already SVG, just read and validate it directly
  if (analysis.isAlreadySvg) {
    const svgContent = await fs.readFile(resolvedPath, 'utf-8');
    const validation = validateLogo(svgContent, analysis.dominantColors);
    const suggestions = generateSuggestions(analysis, validation);

    logger.info(`[Logo Import] SVG passthrough — score: ${validation.score}/100`);
    return { svg: svgContent, analysis, validation, suggestions, generatedBy: 'passthrough' };
  }

  // For raster images: use AI to recreate as SVG
  const context = await collectWorkspaceContext(workspacePath);
  const brandName = context.projectName || 'Brand';
  const industry = context.industry || 'technology';

  const prompt = buildImportPrompt(analysis, brandName, industry);
  logger.info(`[Logo Import] Requesting AI SVG recreation for "${brandName}" (colors: ${analysis.dominantColors.join(', ')})`);

  try {
    const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
      stage: 'coding',
      timeout: AI_TIMEOUT,
      mode: 'ask',
    });

    const responseText = typeof response === 'string' ? response : response.text;
    const svg = processAgentSvgResponse(responseText);

    const validation = validateLogo(svg, analysis.dominantColors);
    const suggestions = generateSuggestions(analysis, validation);

    logger.info(`[Logo Import] AI recreation complete — score: ${validation.score}/100`);
    return { svg, analysis, validation, suggestions, generatedBy: 'ai' };
  } catch (error: any) {
    logger.warn(`[Logo Import] AI recreation failed: ${error.message}`);
    throw new Error(`Failed to convert image to SVG: ${error.message}. Ensure an AI agent runtime (Cursor/opencode) is available.`);
  }
}
