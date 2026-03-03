/**
 * Design Export Service: converts SVG designs to PNG, ICO, and favicon sets.
 * Uses @resvg/resvg-js for SVG rasterization and sharp for resizing/format conversion.
 * Gracefully degrades if dependencies are not installed.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { designService, ensureWorkspaceValid } from './design.service.js';
import { logger } from '../utils/logger.js';

export interface ExportOptions {
  format: 'png' | 'ico' | 'favicon-set' | 'social-media';
  width?: number;
  height?: number;
}

export interface ExportResult {
  designId: string;
  exportedFiles: string[];
  exportDir: string;
}

const FAVICON_SIZES = [16, 32, 48, 180, 512];
const SOCIAL_MEDIA_SIZE = { width: 1200, height: 630 };

async function loadResvg(): Promise<any> {
  try {
    return await import('@resvg/resvg-js');
  } catch {
    throw new Error(
      'Export requires @resvg/resvg-js. Install it: npm install @resvg/resvg-js'
    );
  }
}

async function loadSharp(): Promise<any> {
  try {
    return (await import('sharp')).default;
  } catch {
    throw new Error(
      'Export requires sharp. Install it: npm install sharp'
    );
  }
}

async function svgToPng(svgBuffer: Buffer, width: number, height: number): Promise<Buffer> {
  const { Resvg } = await loadResvg();
  const resvg = new Resvg(svgBuffer, {
    fitTo: { mode: 'width', value: width },
  });
  const rendered = resvg.render();
  const pngData = rendered.asPng();

  const sharp = await loadSharp();
  return sharp(pngData).resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

/**
 * Export a design to the requested format.
 */
export async function exportDesign(
  workspacePath: string,
  designId: string,
  options: ExportOptions
): Promise<ExportResult> {
  await ensureWorkspaceValid(workspacePath);

  const design = await designService.get(workspacePath, designId);
  if (!design) throw new Error(`Design not found: ${designId}`);

  const svgFile = design.artifactPaths.find((p) => p.endsWith('.svg'));
  if (!svgFile) throw new Error(`Design ${designId} has no SVG artifact to export`);

  const designDir = path.join(workspacePath, '.numex', 'designs', designId);
  const exportDir = path.join(designDir, 'exports');
  await fs.mkdir(exportDir, { recursive: true });

  const svgBuffer = await fs.readFile(path.join(designDir, svgFile));
  const exportedFiles: string[] = [];

  if (options.format === 'png') {
    const w = options.width ?? 512;
    const h = options.height ?? 512;
    const pngBuffer = await svgToPng(svgBuffer, w, h);
    const filename = `logo-${w}x${h}.png`;
    await fs.writeFile(path.join(exportDir, filename), pngBuffer);
    exportedFiles.push(`exports/${filename}`);
    logger.info(`[Export] Generated ${filename}`);
  } else if (options.format === 'ico') {
    const pngBuffer = await svgToPng(svgBuffer, 32, 32);
    const sharp = await loadSharp();
    // ICO is not natively supported by sharp; save as 32x32 PNG with .ico extension
    // For true ICO, a dedicated library would be needed — this is a practical approximation
    await fs.writeFile(path.join(exportDir, 'favicon.ico'), pngBuffer);
    exportedFiles.push('exports/favicon.ico');
    logger.info('[Export] Generated favicon.ico (32x32 PNG)');
  } else if (options.format === 'favicon-set') {
    for (const size of FAVICON_SIZES) {
      const pngBuffer = await svgToPng(svgBuffer, size, size);
      const filename = `favicon-${size}x${size}.png`;
      await fs.writeFile(path.join(exportDir, filename), pngBuffer);
      exportedFiles.push(`exports/${filename}`);
    }
    // Also copy original SVG to exports
    await fs.copyFile(path.join(designDir, svgFile), path.join(exportDir, 'favicon.svg'));
    exportedFiles.push('exports/favicon.svg');
    logger.info(`[Export] Generated favicon set (${FAVICON_SIZES.join(', ')}px)`);
  } else if (options.format === 'social-media') {
    const w = SOCIAL_MEDIA_SIZE.width;
    const h = SOCIAL_MEDIA_SIZE.height;
    const sharp = await loadSharp();

    // Create an OG image: logo centered on a white background
    const logoPng = await svgToPng(svgBuffer, 400, 400);
    const ogImage = await sharp({
      create: { width: w, height: h, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
    })
      .composite([{
        input: logoPng,
        gravity: 'centre',
      }])
      .png()
      .toBuffer();

    await fs.writeFile(path.join(exportDir, 'og-image.png'), ogImage);
    exportedFiles.push('exports/og-image.png');
    logger.info(`[Export] Generated og-image.png (${w}x${h})`);
  }

  return {
    designId,
    exportedFiles,
    exportDir: `${designId}/exports`,
  };
}
