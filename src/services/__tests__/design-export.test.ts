/**
 * Design Export tests.
 * Tests the export pipeline with mock design data.
 */

import { join } from 'path';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { readFile } from 'fs/promises';
import { tmpdir } from 'os';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('design-export', () => {
  let workspacePath: string;

  const SIMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <circle cx="100" cy="100" r="80" fill="#2563eb"/>
  <text x="100" y="110" text-anchor="middle" fill="#fff" font-family="system-ui" font-size="24">Test</text>
</svg>`;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'design-export-test-'));
    const designDir = join(workspacePath, '.numex', 'designs', 'test-design');
    mkdirSync(designDir, { recursive: true });
    writeFileSync(join(designDir, 'logo.svg'), SIMPLE_SVG);
    writeFileSync(
      join(designDir, 'metadata.json'),
      JSON.stringify({
        id: 'test-design',
        type: 'logo',
        format: 'svg',
        artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('exportDesign is importable and has correct signature', async () => {
    // This tests that the module loads without crashing
    // Actual rasterization tests require @resvg/resvg-js and sharp to be installed
    const mod = await import('../design-export.js');
    expect(typeof mod.exportDesign).toBe('function');
  });

  it('throws for non-existent design', async () => {
    const { exportDesign } = await import('../design-export.js');
    await expect(
      exportDesign(workspacePath, 'nonexistent', { format: 'png' })
    ).rejects.toThrow('Design not found');
  });

  it('throws when design has no SVG artifact', async () => {
    const designDir = join(workspacePath, '.numex', 'designs', 'no-svg-design');
    mkdirSync(designDir, { recursive: true });
    writeFileSync(
      join(designDir, 'metadata.json'),
      JSON.stringify({
        id: 'no-svg-design',
        type: 'logo',
        format: 'png',
        artifactPaths: ['logo.png'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
    const { exportDesign } = await import('../design-export.js');
    await expect(
      exportDesign(workspacePath, 'no-svg-design', { format: 'png' })
    ).rejects.toThrow(/has no SVG artifact to export/);
  });

  it('exports to PNG format', async () => {
    // Only run if resvg-js and sharp are available
    try {
      await import('@resvg/resvg-js');
      await import('sharp');
    } catch {
      return; // skip if deps not installed
    }

    const { exportDesign } = await import('../design-export.js');
    const result = await exportDesign(workspacePath, 'test-design', {
      format: 'png',
      width: 64,
      height: 64,
    });

    expect(result.designId).toBe('test-design');
    expect(result.exportedFiles.length).toBeGreaterThan(0);
    expect(result.exportedFiles[0]).toContain('.png');

    const pngPath = join(workspacePath, '.numex', 'designs', 'test-design', result.exportedFiles[0]);
    const pngData = await readFile(pngPath);
    // PNG magic bytes: 137 80 78 71
    expect(pngData[0]).toBe(137);
    expect(pngData[1]).toBe(80);
  });

  it('exports favicon set', async () => {
    try {
      await import('@resvg/resvg-js');
      await import('sharp');
    } catch {
      return;
    }

    const { exportDesign } = await import('../design-export.js');
    const result = await exportDesign(workspacePath, 'test-design', { format: 'favicon-set' });

    expect(result.exportedFiles.length).toBeGreaterThanOrEqual(5);
    expect(result.exportedFiles.some((f) => f.includes('favicon-16x16'))).toBe(true);
    expect(result.exportedFiles.some((f) => f.includes('favicon-512x512'))).toBe(true);
    expect(result.exportedFiles.some((f) => f.includes('favicon.svg'))).toBe(true);
  });

  it('exports to ICO format', async () => {
    try {
      await import('@resvg/resvg-js');
      await import('sharp');
    } catch {
      return;
    }

    const { exportDesign } = await import('../design-export.js');
    const result = await exportDesign(workspacePath, 'test-design', { format: 'ico' });

    expect(result.designId).toBe('test-design');
    expect(result.exportedFiles).toContain('exports/favicon.ico');
  });

  it('exports to social-media (OG image)', async () => {
    try {
      await import('@resvg/resvg-js');
      await import('sharp');
    } catch {
      return;
    }

    const { exportDesign } = await import('../design-export.js');
    const result = await exportDesign(workspacePath, 'test-design', { format: 'social-media' });

    expect(result.designId).toBe('test-design');
    expect(result.exportedFiles).toContain('exports/og-image.png');
  });
});
