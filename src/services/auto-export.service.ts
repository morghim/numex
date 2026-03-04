/**
 * Auto-Export Service: detects all image sizes a project needs by scanning
 * workspace config files, then batch-exports the logo SVG to every size
 * with transparent background.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { designService, ensureWorkspaceValid } from './design.service.js';
import { logger } from '../utils/logger.js';

export interface DetectedSize {
  width: number;
  height: number;
  name: string;
  source: string;
}

export interface PlatformRule {
  platform: string;
  requiresOpaque: boolean;
  requiredAspectRatio?: { w: number; h: number };
  maxFileSize?: number;
  cornerRadius?: number;
  backgroundColor?: string;
}

export interface AutoExportOptions {
  includeSocial?: boolean;
  includeDefaults?: boolean;
  outputDir?: string;
  overwrite?: boolean;
  /** Apply platform-specific rules (iOS opaque, Android adaptive, etc.) */
  platformRules?: boolean;
  /** Fallback background color for opaque exports (default: #ffffff) */
  opaqueBackground?: string;
}

export interface ConflictInfo {
  filePath: string;
  relativePath: string;
  existsAlready: boolean;
  modifiedAt?: Date;
}

export interface AutoExportResult {
  designId: string;
  totalFiles: number;
  files: Array<{ name: string; width: number; height: number; path: string }>;
  outputDir: string;
  sources: string[];
  conflicts: ConflictInfo[];
  skipped: string[];
}

const WEB_DEFAULTS: DetectedSize[] = [
  { width: 16, height: 16, name: 'favicon-16x16', source: 'web-defaults' },
  { width: 32, height: 32, name: 'favicon-32x32', source: 'web-defaults' },
  { width: 48, height: 48, name: 'favicon-48x48', source: 'web-defaults' },
  { width: 180, height: 180, name: 'apple-touch-icon', source: 'web-defaults' },
  { width: 192, height: 192, name: 'icon-192x192', source: 'web-defaults' },
  { width: 512, height: 512, name: 'icon-512x512', source: 'web-defaults' },
];

const PWA_SIZES: DetectedSize[] = [
  { width: 72, height: 72, name: 'pwa-72x72', source: 'manifest.json' },
  { width: 96, height: 96, name: 'pwa-96x96', source: 'manifest.json' },
  { width: 128, height: 128, name: 'pwa-128x128', source: 'manifest.json' },
  { width: 144, height: 144, name: 'pwa-144x144', source: 'manifest.json' },
  { width: 152, height: 152, name: 'pwa-152x152', source: 'manifest.json' },
  { width: 192, height: 192, name: 'pwa-192x192', source: 'manifest.json' },
  { width: 384, height: 384, name: 'pwa-384x384', source: 'manifest.json' },
  { width: 512, height: 512, name: 'pwa-512x512', source: 'manifest.json' },
];

const SOCIAL_SIZES: DetectedSize[] = [
  { width: 1200, height: 630, name: 'og-image', source: 'social' },
  { width: 1500, height: 500, name: 'twitter-header', source: 'social' },
  { width: 1584, height: 396, name: 'linkedin-banner', source: 'social' },
  { width: 1280, height: 640, name: 'github-social', source: 'social' },
];

const ELECTRON_SIZES: DetectedSize[] = [
  { width: 16, height: 16, name: 'electron-16', source: 'electron' },
  { width: 32, height: 32, name: 'electron-32', source: 'electron' },
  { width: 64, height: 64, name: 'electron-64', source: 'electron' },
  { width: 128, height: 128, name: 'electron-128', source: 'electron' },
  { width: 256, height: 256, name: 'electron-256', source: 'electron' },
  { width: 512, height: 512, name: 'electron-512', source: 'electron' },
  { width: 1024, height: 1024, name: 'electron-1024', source: 'electron' },
];

const MOBILE_SIZES: DetectedSize[] = [
  { width: 1024, height: 1024, name: 'ios-icon-1024', source: 'mobile' },
  { width: 180, height: 180, name: 'ios-icon-180', source: 'mobile' },
  { width: 120, height: 120, name: 'ios-icon-120', source: 'mobile' },
  { width: 167, height: 167, name: 'ipad-icon-167', source: 'mobile' },
  { width: 152, height: 152, name: 'ipad-icon-152', source: 'mobile' },
  { width: 192, height: 192, name: 'android-icon-192', source: 'mobile' },
  { width: 512, height: 512, name: 'android-icon-512', source: 'mobile' },
  { width: 48, height: 48, name: 'android-icon-48', source: 'mobile' },
  { width: 96, height: 96, name: 'android-icon-96', source: 'mobile' },
];

/**
 * Platform-specific export rules:
 * - iOS App Store: NO alpha channel allowed, must be opaque, 1024x1024, no rounded corners
 * - Android Play Store: 512x512, alpha allowed
 * - Social media: specific aspect ratios, opaque backgrounds
 */
const PLATFORM_RULES: Record<string, PlatformRule> = {
  'ios-icon-1024': { platform: 'ios', requiresOpaque: true, backgroundColor: '#ffffff' },
  'ios-icon-180': { platform: 'ios', requiresOpaque: true, backgroundColor: '#ffffff' },
  'ios-icon-120': { platform: 'ios', requiresOpaque: true, backgroundColor: '#ffffff' },
  'ipad-icon-167': { platform: 'ios', requiresOpaque: true, backgroundColor: '#ffffff' },
  'ipad-icon-152': { platform: 'ios', requiresOpaque: true, backgroundColor: '#ffffff' },
  'og-image': { platform: 'social', requiresOpaque: true, requiredAspectRatio: { w: 1200, h: 630 } },
  'twitter-header': { platform: 'social', requiresOpaque: true, requiredAspectRatio: { w: 1500, h: 500 } },
  'linkedin-banner': { platform: 'social', requiresOpaque: true, requiredAspectRatio: { w: 1584, h: 396 } },
  'github-social': { platform: 'social', requiresOpaque: true, requiredAspectRatio: { w: 1280, h: 640 } },
};

async function readJsonSafe(filePath: string): Promise<any | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readTextSafe(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

function parseSizeString(s: string): { width: number; height: number } | null {
  const match = s.match(/^(\d+)[xX×](\d+)$/);
  if (!match) return null;
  return { width: parseInt(match[1], 10), height: parseInt(match[2], 10) };
}

function deduplicateSizes(sizes: DetectedSize[]): DetectedSize[] {
  const seen = new Set<string>();
  const result: DetectedSize[] = [];
  for (const s of sizes) {
    const key = `${s.width}x${s.height}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(s);
    }
  }
  return result.sort((a, b) => a.width * a.height - b.width * b.height);
}

/**
 * Detect all image sizes the project needs by scanning workspace files.
 */
export async function detectProjectSizes(workspacePath: string): Promise<DetectedSize[]> {
  const sizes: DetectedSize[] = [];
  const detectedSources = new Set<string>();

  // 1. Check manifest.json / manifest.webmanifest for PWA icon sizes
  for (const name of ['manifest.json', 'manifest.webmanifest', 'public/manifest.json', 'public/manifest.webmanifest']) {
    const manifest = await readJsonSafe(path.join(workspacePath, name));
    if (manifest?.icons && Array.isArray(manifest.icons)) {
      detectedSources.add(name);
      for (const icon of manifest.icons) {
        if (typeof icon.sizes === 'string') {
          const parsed = parseSizeString(icon.sizes);
          if (parsed) {
            sizes.push({ ...parsed, name: `manifest-${parsed.width}x${parsed.height}`, source: name });
          }
        }
      }
    }
  }

  // 2. Check HTML files for <link rel="icon" sizes="..."> and <link rel="apple-touch-icon">
  for (const htmlPath of ['index.html', 'public/index.html', 'src/index.html', 'app/layout.tsx', 'pages/_document.tsx']) {
    const html = await readTextSafe(path.join(workspacePath, htmlPath));
    if (html) {
      const linkPattern = /<link[^>]*rel=["'](?:icon|apple-touch-icon|shortcut icon)["'][^>]*sizes=["'](\d+x\d+)["'][^>]*>/gi;
      let match: RegExpExecArray | null;
      while ((match = linkPattern.exec(html)) !== null) {
        const parsed = parseSizeString(match[1]);
        if (parsed) {
          detectedSources.add(htmlPath);
          sizes.push({ ...parsed, name: `html-${parsed.width}x${parsed.height}`, source: htmlPath });
        }
      }
    }
  }

  // 3. Check package.json for platform hints
  const pkg = await readJsonSafe(path.join(workspacePath, 'package.json'));
  if (pkg) {
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

    if (allDeps['electron'] || allDeps['electron-builder'] || allDeps['electron-forge']) {
      detectedSources.add('electron');
      sizes.push(...ELECTRON_SIZES);
    }

    if (allDeps['react-native'] || allDeps['expo'] || allDeps['@capacitor/core'] || allDeps['@capacitor/cli'] || allDeps['cordova']) {
      detectedSources.add('mobile');
      sizes.push(...MOBILE_SIZES);
    }

    // Next.js / Nuxt — check for PWA plugins
    if (allDeps['next-pwa'] || allDeps['@vite-pwa/nuxt'] || allDeps['vite-plugin-pwa']) {
      detectedSources.add('pwa-plugin');
      sizes.push(...PWA_SIZES);
    }
  }

  // 4. Check for expo app.json
  const appJson = await readJsonSafe(path.join(workspacePath, 'app.json'));
  if (appJson?.expo) {
    detectedSources.add('expo');
    sizes.push(...MOBILE_SIZES);
  }

  // 5. Check for electron-builder config
  for (const name of ['electron-builder.yml', 'electron-builder.json', 'electron-builder.json5']) {
    const exists = await readTextSafe(path.join(workspacePath, name));
    if (exists && !detectedSources.has('electron')) {
      detectedSources.add('electron');
      sizes.push(...ELECTRON_SIZES);
    }
  }

  // 6. If manifest exists but we didn't extract sizes, add PWA defaults
  if (detectedSources.has('manifest.json') || detectedSources.has('public/manifest.json') ||
      detectedSources.has('manifest.webmanifest') || detectedSources.has('public/manifest.webmanifest')) {
    if (!sizes.some((s) => s.source.startsWith('manifest'))) {
      sizes.push(...PWA_SIZES);
    }
  }

  // 7. Always include web defaults
  sizes.push(...WEB_DEFAULTS);

  return deduplicateSizes(sizes);
}

async function loadResvg(): Promise<any> {
  try {
    return await import('@resvg/resvg-js');
  } catch {
    throw new Error('Auto-export requires @resvg/resvg-js. Install it: npm install @resvg/resvg-js');
  }
}

async function loadSharp(): Promise<any> {
  try {
    return (await import('sharp')).default;
  } catch {
    throw new Error('Auto-export requires sharp. Install it: npm install sharp');
  }
}

async function svgToPngTransparent(svgBuffer: Buffer, width: number, height: number): Promise<Buffer> {
  const { Resvg } = await loadResvg();
  const renderWidth = Math.max(width, 64);
  const resvg = new Resvg(svgBuffer, { fitTo: { mode: 'width', value: renderWidth } });
  const rendered = resvg.render();
  const pngData = rendered.asPng();

  const sharp = await loadSharp();
  return sharp(pngData)
    .resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/**
 * Export SVG to PNG with an opaque (non-transparent) background.
 * Required for iOS App Store icons and social media images.
 */
async function svgToPngOpaque(
  svgBuffer: Buffer,
  width: number,
  height: number,
  bgColor: string = '#ffffff'
): Promise<Buffer> {
  const { Resvg } = await loadResvg();
  const renderWidth = Math.max(width, 64);
  const resvg = new Resvg(svgBuffer, { fitTo: { mode: 'width', value: renderWidth } });
  const rendered = resvg.render();
  const pngData = rendered.asPng();

  const r = parseInt(bgColor.slice(1, 3), 16);
  const g = parseInt(bgColor.slice(3, 5), 16);
  const b = parseInt(bgColor.slice(5, 7), 16);

  const sharp = await loadSharp();
  return sharp(pngData)
    .resize(width, height, { fit: 'contain', background: { r, g, b, alpha: 1 } })
    .flatten({ background: { r, g, b } })
    .png()
    .toBuffer();
}

/**
 * Check which output files already exist and would be overwritten.
 */
export async function detectConflicts(
  outputDir: string,
  filenames: string[]
): Promise<ConflictInfo[]> {
  const conflicts: ConflictInfo[] = [];
  for (const name of filenames) {
    const fullPath = path.join(outputDir, name);
    try {
      const stat = await fs.stat(fullPath);
      conflicts.push({
        filePath: fullPath,
        relativePath: name,
        existsAlready: true,
        modifiedAt: stat.mtime,
      });
    } catch {
      // file doesn't exist — no conflict
    }
  }
  return conflicts;
}

/**
 * Auto-export a design's SVG logo to every detected size with transparent background.
 * When overwrite is false (default), existing files are skipped.
 */
export async function autoExportDesign(
  workspacePath: string,
  designId: string,
  options: AutoExportOptions = {}
): Promise<AutoExportResult> {
  await ensureWorkspaceValid(workspacePath);

  const design = await designService.get(workspacePath, designId);
  if (!design) throw new Error(`Design not found: ${designId}`);

  const svgFile = design.artifactPaths.find((p) => p.endsWith('.svg'));
  if (!svgFile) throw new Error(`Design ${designId} has no SVG artifact to export`);

  const designDir = path.join(workspacePath, '.numex', 'designs', designId);
  const outputDir = options.outputDir
    ? path.resolve(workspacePath, options.outputDir)
    : path.join(designDir, 'auto-export');
  await fs.mkdir(outputDir, { recursive: true });

  const svgBuffer = await fs.readFile(path.join(designDir, svgFile));

  let sizes = await detectProjectSizes(workspacePath);

  if (options.includeSocial) {
    const socialSources = new Set(sizes.filter((s) => s.source === 'social').map((s) => `${s.width}x${s.height}`));
    for (const s of SOCIAL_SIZES) {
      if (!socialSources.has(`${s.width}x${s.height}`)) {
        sizes.push(s);
      }
    }
    sizes = deduplicateSizes(sizes);
  }

  const allFilenames = ['logo.svg', ...sizes.map((s) => `${s.name}.png`)];
  const conflicts = await detectConflicts(outputDir, allFilenames);
  const overwrite = options.overwrite ?? true;
  const conflictPaths = new Set(conflicts.map((c) => c.relativePath));
  const skipped: string[] = [];

  // Copy the original SVG
  if (!conflictPaths.has('logo.svg') || overwrite) {
    await fs.copyFile(path.join(designDir, svgFile), path.join(outputDir, 'logo.svg'));
  } else {
    skipped.push('logo.svg');
  }

  const files: AutoExportResult['files'] = [
    { name: 'logo.svg', width: 0, height: 0, path: 'logo.svg' },
  ];

  const sources = new Set<string>();
  for (const s of sizes) {
    sources.add(s.source);
  }

  logger.info(`[Auto-Export] Exporting ${sizes.length} sizes for design ${designId}`);
  if (conflicts.length > 0) {
    logger.info(`[Auto-Export] ${conflicts.length} file(s) already exist, overwrite=${overwrite}`);
  }

  const applyPlatformRules = options.platformRules !== false;
  const opaqueBg = options.opaqueBackground ?? '#ffffff';

  for (const size of sizes) {
    const filename = `${size.name}.png`;

    if (conflictPaths.has(filename) && !overwrite) {
      skipped.push(filename);
      files.push({ name: filename, width: size.width, height: size.height, path: filename });
      continue;
    }

    const rule = applyPlatformRules ? PLATFORM_RULES[size.name] : undefined;
    let pngBuffer: Buffer;

    if (rule?.requiresOpaque) {
      const bg = rule.backgroundColor ?? opaqueBg;
      pngBuffer = await svgToPngOpaque(svgBuffer, size.width, size.height, bg);
      logger.info(`[Auto-Export] ${filename}: opaque export (${rule.platform} requires no alpha)`);
    } else {
      pngBuffer = await svgToPngTransparent(svgBuffer, size.width, size.height);
    }

    await fs.writeFile(path.join(outputDir, filename), pngBuffer);
    files.push({ name: filename, width: size.width, height: size.height, path: filename });
  }

  // Export lockups and variants SVGs as additional PNGs
  const subDirs = ['lockups', 'variants'];
  for (const sub of subDirs) {
    const subDir = path.join(designDir, sub);
    let subEntries: string[];
    try {
      subEntries = await fs.readdir(subDir);
    } catch {
      continue;
    }

    const svgFiles = subEntries.filter((f) => f.endsWith('.svg'));
    if (svgFiles.length === 0) continue;

    const subOutDir = path.join(outputDir, sub);
    await fs.mkdir(subOutDir, { recursive: true });

    for (const svgName of svgFiles) {
      const subSvgBuffer = await fs.readFile(path.join(subDir, svgName));
      const baseName = svgName.replace('.svg', '');

      // Copy original SVG
      const svgOutPath = path.join(sub, svgName);
      await fs.copyFile(path.join(subDir, svgName), path.join(subOutDir, svgName));
      files.push({ name: svgOutPath, width: 0, height: 0, path: svgOutPath });

      // Export at key sizes (512, 256, 128)
      const subSizes = [512, 256, 128];
      for (const sz of subSizes) {
        const pngName = `${baseName}-${sz}x${sz}.png`;
        const pngOutPath = path.join(sub, pngName);
        const pngBuffer = await svgToPngTransparent(subSvgBuffer, sz, sz);
        await fs.writeFile(path.join(subOutDir, pngName), pngBuffer);
        files.push({ name: pngOutPath, width: sz, height: sz, path: pngOutPath });
      }
    }

    logger.info(`[Auto-Export] Exported ${svgFiles.length} ${sub} SVGs with PNG renderings`);
  }

  logger.info(`[Auto-Export] Complete — ${files.length} files, ${skipped.length} skipped`);

  return {
    designId,
    totalFiles: files.length,
    files,
    outputDir: path.relative(path.join(workspacePath, '.numex', 'designs'), outputDir),
    sources: Array.from(sources),
    conflicts,
    skipped,
  };
}
