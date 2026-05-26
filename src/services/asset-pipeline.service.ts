/**
 * Multi-Format Asset Pipeline: generates metadata and configuration files
 * (PWA manifests, social media specs, email headers) for design assets.
 * Actual image rasterization is handled by the design-export service.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger.js';

export interface AssetPipelineOptions {
  designId: string;
  projectName?: string;
  includePWA?: boolean;
  includeSocial?: boolean;
  includeEmail?: boolean;
}

export interface AssetPipelineResult {
  designId: string;
  files: string[];
  manifestGenerated: boolean;
  zipPath?: string;
}

const DEFAULT_PWA_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];

export function generatePWAManifestIcons(
  sizes: number[] = DEFAULT_PWA_SIZES
): Array<{ src: string; sizes: string; type: string }> {
  return sizes.map((size) => ({
    src: `icons/icon-${size}x${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
  }));
}

export function generateManifestJson(
  projectName: string,
  icons: Array<{ src: string; sizes: string; type: string }>
): string {
  const manifest = {
    name: projectName,
    short_name: projectName,
    icons,
    theme_color: '#ffffff',
    background_color: '#ffffff',
    display: 'standalone',
  };
  return JSON.stringify(manifest, null, 2);
}

export function generateEmailHeaderHtml(
  logoSrc: string,
  brandColor: string,
  projectName: string
): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td style="background-color: ${brandColor}; height: 4px;"></td>
    </tr>
    <tr>
      <td align="center" style="padding: 24px 16px;">
        <img src="${logoSrc}" alt="${projectName} logo" style="max-width: 160px; height: auto; display: block;" />
      </td>
    </tr>
    <tr>
      <td align="center" style="padding: 0 16px 24px; font-size: 20px; font-weight: bold; color: #333333;">
        ${projectName}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function runAssetPipeline(
  workspacePath: string,
  options: AssetPipelineOptions
): Promise<AssetPipelineResult> {
  const designDir = path.join(workspacePath, '.numex', 'designs', options.designId);
  const assetsDir = path.join(designDir, 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  const files: string[] = [];
  let manifestGenerated = false;

  const projectName = options.projectName ?? 'Project';

  // Find existing SVG for the design
  let svgFilename: string | undefined;
  try {
    const entries = await fs.readdir(designDir);
    svgFilename = entries.find((e) => e.endsWith('.svg'));
  } catch {
    // design dir may not exist yet
  }

  if (options.includePWA) {
    const icons = generatePWAManifestIcons();
    const manifestContent = generateManifestJson(projectName, icons);
    const manifestPath = path.join(assetsDir, 'manifest.json');
    await fs.writeFile(manifestPath, manifestContent);
    files.push('assets/manifest.json');
    manifestGenerated = true;
    logger.info(`[Asset Pipeline] Generated manifest.json with ${icons.length} icon entries`);
  }

  if (options.includeSocial) {
    const socialMedia = {
      platforms: {
        twitter: { headerWidth: 1500, headerHeight: 500, format: 'png' },
        linkedin: { bannerWidth: 1584, bannerHeight: 396, format: 'png' },
        github: { socialWidth: 1280, socialHeight: 640, format: 'png' },
      },
      sourceDesign: options.designId,
      sourceSvg: svgFilename ?? null,
    };
    const socialPath = path.join(assetsDir, 'social-media.json');
    await fs.writeFile(socialPath, JSON.stringify(socialMedia, null, 2));
    files.push('assets/social-media.json');
    logger.info('[Asset Pipeline] Generated social-media.json');
  }

  if (options.includeEmail) {
    const logoSrc = svgFilename ? `cid:logo` : 'logo.png';
    const brandColor = '#333333';
    const html = generateEmailHeaderHtml(logoSrc, brandColor, projectName);
    const emailPath = path.join(assetsDir, 'email-header.html');
    await fs.writeFile(emailPath, html);
    files.push('assets/email-header.html');
    logger.info('[Asset Pipeline] Generated email-header.html');
  }

  logger.info(`[Asset Pipeline] Pipeline complete — ${files.length} files generated`);

  return {
    designId: options.designId,
    files,
    manifestGenerated,
  };
}
