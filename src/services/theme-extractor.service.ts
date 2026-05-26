/**
 * Theme Extractor Service: extracts color definitions from CSS custom properties,
 * SCSS/SASS variables, CSS-in-JS theme objects, and manifest branding metadata.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger.js';

export interface ThemeColor {
  name: string;
  value: string;
  source: string;
}

export interface ManifestBranding {
  themeColor?: string;
  backgroundColor?: string;
  appName?: string;
  existingFavicons: string[];
}

export interface ThemeExtractionResult {
  colors: ThemeColor[];
  manifest: ManifestBranding;
}

const CSS_SCAN_PATHS = [
  'src/globals.css',
  'src/styles/globals.css',
  'app/globals.css',
  'styles/globals.css',
  'src/index.css',
  'src/app.css',
  'src/styles/variables.css',
  'styles/variables.css',
  'src/styles/theme.css',
  'css/variables.css',
  'src/styles.css',
];

const SCSS_SCAN_PATHS = [
  'src/styles/_variables.scss',
  'src/styles/variables.scss',
  'src/_variables.scss',
  'styles/_variables.scss',
  'src/styles/_colors.scss',
  'src/scss/_variables.scss',
  'src/sass/_variables.sass',
];

const THEME_JS_PATHS = [
  'src/theme.ts',
  'src/theme.js',
  'src/lib/theme.ts',
  'src/lib/theme.js',
  'src/styles/theme.ts',
  'src/styles/theme.js',
  'src/config/theme.ts',
  'theme.ts',
  'theme.js',
  'src/theme/index.ts',
  'src/theme/index.js',
  'src/theme/colors.ts',
  'src/theme/colors.js',
];

const MANIFEST_PATHS = [
  'manifest.json',
  'manifest.webmanifest',
  'public/manifest.json',
  'public/manifest.webmanifest',
  'public/site.webmanifest',
];

const HTML_PATHS = [
  'index.html',
  'public/index.html',
  'src/index.html',
];

async function readFileSafe(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

async function readJsonSafe(filePath: string): Promise<any | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isValidHex(value: string): boolean {
  return /^#(?:[0-9a-fA-F]{3}){1,2}$/.test(value);
}

/**
 * Extract CSS custom properties (--variable-name: #hex).
 */
export function extractCssCustomProperties(content: string, source: string): ThemeColor[] {
  const colors: ThemeColor[] = [];
  const pattern = /--([\w-]+)\s*:\s*(#(?:[0-9a-fA-F]{3}){1,2})\b/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    colors.push({ name: match[1], value: match[2].toLowerCase(), source });
  }
  return colors;
}

/**
 * Extract SCSS/SASS variables ($variable-name: #hex).
 */
export function extractScssVariables(content: string, source: string): ThemeColor[] {
  const colors: ThemeColor[] = [];
  const pattern = /\$([\w-]+)\s*:\s*(#(?:[0-9a-fA-F]{3}){1,2})\b/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    colors.push({ name: match[1], value: match[2].toLowerCase(), source });
  }
  return colors;
}

/**
 * Extract color-like key/value pairs from JS/TS theme files.
 * Matches patterns like: primary: '#2563eb' or "brand-blue": "#1e40af"
 */
export function extractJsThemeColors(content: string, source: string): ThemeColor[] {
  const colors: ThemeColor[] = [];
  const pattern = /['"]?([\w-]+)['"]?\s*:\s*['"]?(#(?:[0-9a-fA-F]{3}){1,2})\b['"]?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    colors.push({ name: match[1], value: match[2].toLowerCase(), source });
  }
  return colors;
}

/**
 * Extract branding from HTML meta tags.
 */
export function extractHtmlBranding(html: string): {
  themeColor?: string;
  appName?: string;
  favicons: string[];
} {
  let themeColor: string | undefined;
  let appName: string | undefined;
  const favicons: string[] = [];

  const themeColorMatch = html.match(/<meta[^>]*name=["']theme-color["'][^>]*content=["']([^"']+)["']/i);
  if (themeColorMatch && isValidHex(themeColorMatch[1])) {
    themeColor = themeColorMatch[1].toLowerCase();
  }

  const appNameMatch = html.match(/<meta[^>]*name=["']application-name["'][^>]*content=["']([^"']+)["']/i);
  if (appNameMatch) {
    appName = appNameMatch[1];
  }

  const faviconPattern = /<link[^>]*rel=["'](?:icon|apple-touch-icon|shortcut icon)["'][^>]*href=["']([^"']+)["']/gi;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = faviconPattern.exec(html)) !== null) {
    favicons.push(fMatch[1]);
  }

  return { themeColor, appName, favicons };
}

/**
 * Extract branding from manifest.json.
 */
function extractManifestBranding(manifest: any): ManifestBranding {
  const branding: ManifestBranding = { existingFavicons: [] };

  if (manifest.theme_color && isValidHex(manifest.theme_color)) {
    branding.themeColor = manifest.theme_color.toLowerCase();
  }
  if (manifest.background_color && isValidHex(manifest.background_color)) {
    branding.backgroundColor = manifest.background_color.toLowerCase();
  }
  branding.appName = manifest.name || manifest.short_name;

  if (Array.isArray(manifest.icons)) {
    for (const icon of manifest.icons) {
      if (icon.src) branding.existingFavicons.push(icon.src);
    }
  }

  return branding;
}

function deduplicateColors(colors: ThemeColor[]): ThemeColor[] {
  const seen = new Set<string>();
  const result: ThemeColor[] = [];
  for (const c of colors) {
    const key = `${c.name}:${c.value}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(c);
    }
  }
  return result;
}

/**
 * Extract theme colors and manifest branding from the workspace.
 */
export async function extractTheme(workspacePath: string): Promise<ThemeExtractionResult> {
  const colors: ThemeColor[] = [];
  let manifest: ManifestBranding = { existingFavicons: [] };

  // 1. Scan CSS files for custom properties
  for (const cssPath of CSS_SCAN_PATHS) {
    const content = await readFileSafe(path.join(workspacePath, cssPath));
    if (content) {
      colors.push(...extractCssCustomProperties(content, cssPath));
    }
  }

  // 2. Scan SCSS/SASS files for variables
  for (const scssPath of SCSS_SCAN_PATHS) {
    const content = await readFileSafe(path.join(workspacePath, scssPath));
    if (content) {
      colors.push(...extractScssVariables(content, scssPath));
    }
  }

  // 3. Scan JS/TS theme files
  for (const jsPath of THEME_JS_PATHS) {
    const content = await readFileSafe(path.join(workspacePath, jsPath));
    if (content) {
      colors.push(...extractJsThemeColors(content, jsPath));
    }
  }

  // 4. Scan manifest files
  for (const mPath of MANIFEST_PATHS) {
    const data = await readJsonSafe(path.join(workspacePath, mPath));
    if (data) {
      manifest = extractManifestBranding(data);
      if (manifest.themeColor) {
        colors.push({ name: 'theme-color', value: manifest.themeColor, source: mPath });
      }
      if (manifest.backgroundColor) {
        colors.push({ name: 'background-color', value: manifest.backgroundColor, source: mPath });
      }
      break;
    }
  }

  // 5. Scan HTML for meta theme-color and favicon links
  for (const htmlPath of HTML_PATHS) {
    const content = await readFileSafe(path.join(workspacePath, htmlPath));
    if (content) {
      const htmlBranding = extractHtmlBranding(content);
      if (htmlBranding.themeColor) {
        colors.push({ name: 'theme-color', value: htmlBranding.themeColor, source: htmlPath });
        if (!manifest.themeColor) manifest.themeColor = htmlBranding.themeColor;
      }
      if (htmlBranding.appName && !manifest.appName) {
        manifest.appName = htmlBranding.appName;
      }
      if (htmlBranding.favicons.length && manifest.existingFavicons.length === 0) {
        manifest.existingFavicons = htmlBranding.favicons;
      }
      break;
    }
  }

  const dedupedColors = deduplicateColors(colors);

  if (dedupedColors.length > 0) {
    logger.info(`[Theme Extractor] Found ${dedupedColors.length} theme color(s) from workspace`);
  }

  return { colors: dedupedColors, manifest };
}
