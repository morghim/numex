/**
 * Brand Scanner Service: scans the workspace for existing logo, favicon,
 * and brand asset files. Extracts dominant colors from SVGs and PNGs.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger.js';

export interface BrandAsset {
  path: string;
  relativePath: string;
  format: 'svg' | 'png' | 'ico' | 'jpg' | 'webp';
  colors: string[];
  sizeBytes: number;
}

export interface BrandScanResult {
  assets: BrandAsset[];
  dominantColors: string[];
  hasLogo: boolean;
  hasFavicon: boolean;
}

const SCAN_DIRS = [
  '',
  'public',
  'public/images',
  'src/assets',
  'src/images',
  'assets',
  'static',
  'static/images',
  'app',
  'img',
  'images',
];

const BRAND_FILE_PATTERNS = [
  /^logo\./i,
  /^brand\./i,
  /^icon\./i,
  /^favicon\./i,
  /^apple-touch-icon/i,
  /^android-chrome/i,
  /^mstile/i,
  /^og-image\./i,
  /^social\./i,
  /^banner\./i,
  /^header-logo\./i,
  /^site-logo\./i,
  /^app-icon\./i,
];

const IMAGE_EXTENSIONS = new Set(['.svg', '.png', '.ico', '.jpg', '.jpeg', '.webp']);

function getFormat(ext: string): BrandAsset['format'] | null {
  switch (ext.toLowerCase()) {
    case '.svg': return 'svg';
    case '.png': return 'png';
    case '.ico': return 'ico';
    case '.jpg': case '.jpeg': return 'jpg';
    case '.webp': return 'webp';
    default: return null;
  }
}

function isBrandFile(filename: string): boolean {
  return BRAND_FILE_PATTERNS.some((p) => p.test(filename));
}

/**
 * Extract hex colors from SVG content (fill, stroke, stop-color, style attributes).
 */
export function extractColorsFromSvg(svgContent: string): string[] {
  const colors = new Set<string>();
  const hexPattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  let match: RegExpExecArray | null;
  while ((match = hexPattern.exec(svgContent)) !== null) {
    const normalized = normalizeHex(match[0]);
    if (normalized && !isBlackOrWhite(normalized)) {
      colors.add(normalized);
    }
  }

  const rgbPattern = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g;
  while ((match = rgbPattern.exec(svgContent)) !== null) {
    const hex = rgbToHex(parseInt(match[1]), parseInt(match[2]), parseInt(match[3]));
    if (!isBlackOrWhite(hex)) {
      colors.add(hex);
    }
  }

  return Array.from(colors).slice(0, 10);
}

/**
 * Extract dominant colors from a PNG image using sharp's stats.
 */
export async function extractColorsFromPng(filePath: string): Promise<string[]> {
  try {
    const sharp = (await import('sharp')).default;
    const image = sharp(filePath);
    const stats = await image.stats();

    const colors: string[] = [];
    for (const channel of stats.channels) {
      if (colors.length >= 5) break;
      const hex = rgbToHex(
        Math.round(channel.mean),
        Math.round(channel.mean),
        Math.round(channel.mean)
      );
      if (!isBlackOrWhite(hex)) {
        colors.push(hex);
      }
    }

    const { dominant } = stats;
    if (dominant) {
      const domHex = rgbToHex(dominant.r, dominant.g, dominant.b);
      if (!isBlackOrWhite(domHex) && !colors.includes(domHex)) {
        colors.unshift(domHex);
      }
    }

    return colors.slice(0, 5);
  } catch {
    return [];
  }
}

function normalizeHex(hex: string): string {
  hex = hex.toLowerCase();
  if (hex.length === 4) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return hex;
}

function isBlackOrWhite(hex: string): boolean {
  const bw = ['#000000', '#ffffff', '#000', '#fff'];
  return bw.includes(hex.toLowerCase());
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Scan the workspace for existing brand/logo/favicon assets.
 */
export async function scanBrandAssets(workspacePath: string): Promise<BrandScanResult> {
  const assets: BrandAsset[] = [];
  const seenPaths = new Set<string>();

  for (const dir of SCAN_DIRS) {
    const fullDir = path.join(workspacePath, dir);
    let entries: string[];
    try {
      entries = await fs.readdir(fullDir);
    } catch {
      continue;
    }

    for (const entry of entries) {
      const ext = path.extname(entry);
      if (!IMAGE_EXTENSIONS.has(ext.toLowerCase())) continue;
      if (!isBrandFile(entry)) continue;

      const fullPath = path.join(fullDir, entry);
      const relativePath = path.join(dir, entry);

      if (seenPaths.has(relativePath)) continue;
      seenPaths.add(relativePath);

      const format = getFormat(ext);
      if (!format) continue;

      let sizeBytes = 0;
      try {
        const stat = await fs.stat(fullPath);
        sizeBytes = stat.size;
      } catch {
        continue;
      }

      let colors: string[] = [];
      try {
        if (format === 'svg') {
          const content = await fs.readFile(fullPath, 'utf-8');
          colors = extractColorsFromSvg(content);
        } else if (format === 'png') {
          colors = await extractColorsFromPng(fullPath);
        }
      } catch {
        logger.debug(`[Brand Scanner] Could not extract colors from ${relativePath}`);
      }

      assets.push({ path: fullPath, relativePath, format, colors, sizeBytes });
    }
  }

  const allColors = new Map<string, number>();
  for (const asset of assets) {
    for (const color of asset.colors) {
      allColors.set(color, (allColors.get(color) ?? 0) + 1);
    }
  }
  const dominantColors = Array.from(allColors.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([color]) => color)
    .slice(0, 8);

  const hasLogo = assets.some((a) => /logo/i.test(a.relativePath));
  const hasFavicon = assets.some((a) => /favicon/i.test(a.relativePath));

  if (assets.length > 0) {
    logger.info(`[Brand Scanner] Found ${assets.length} brand asset(s), ${dominantColors.length} dominant color(s)`);
  }

  return { assets, dominantColors, hasLogo, hasFavicon };
}
