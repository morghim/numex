import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import { detectProjectSizes, autoExportDesign } from '../auto-export.service.js';

function makeWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'auto-export-'));
}

describe('detectProjectSizes', () => {
  let ws: string;

  beforeEach(() => { ws = makeWorkspace(); });
  afterEach(() => { rmSync(ws, { recursive: true, force: true }); });

  it('returns web defaults when workspace has no config files', async () => {
    const sizes = await detectProjectSizes(ws);
    expect(sizes.length).toBeGreaterThanOrEqual(6);
    expect(sizes.some((s) => s.name === 'favicon-16x16')).toBe(true);
    expect(sizes.some((s) => s.name === 'favicon-32x32')).toBe(true);
    expect(sizes.some((s) => s.name === 'icon-512x512')).toBe(true);
  });

  it('detects sizes from manifest.json icons', async () => {
    const manifest = {
      name: 'Test',
      icons: [
        { src: '/icon-72.png', sizes: '72x72', type: 'image/png' },
        { src: '/icon-256.png', sizes: '256x256', type: 'image/png' },
      ],
    };
    writeFileSync(join(ws, 'manifest.json'), JSON.stringify(manifest));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.width === 72 && s.height === 72)).toBe(true);
    expect(sizes.some((s) => s.width === 256 && s.height === 256)).toBe(true);
  });

  it('detects sizes from public/manifest.webmanifest', async () => {
    mkdirSync(join(ws, 'public'), { recursive: true });
    const manifest = {
      name: 'Test',
      icons: [
        { src: '/icon-384.png', sizes: '384x384', type: 'image/png' },
      ],
    };
    writeFileSync(join(ws, 'public', 'manifest.webmanifest'), JSON.stringify(manifest));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.width === 384 && s.height === 384)).toBe(true);
  });

  it('detects Electron from package.json', async () => {
    writeFileSync(join(ws, 'package.json'), JSON.stringify({
      name: 'my-app',
      dependencies: { electron: '^28.0.0' },
    }));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.source === 'electron')).toBe(true);
    expect(sizes.some((s) => s.width === 1024 && s.height === 1024)).toBe(true);
    expect(sizes.some((s) => s.width === 256 && s.height === 256)).toBe(true);
  });

  it('detects mobile from react-native in package.json', async () => {
    writeFileSync(join(ws, 'package.json'), JSON.stringify({
      name: 'my-app',
      dependencies: { 'react-native': '0.73.0' },
    }));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.source === 'mobile')).toBe(true);
    expect(sizes.some((s) => s.name === 'ios-icon-1024')).toBe(true);
    expect(sizes.some((s) => s.name === 'android-icon-192')).toBe(true);
  });

  it('detects mobile from expo app.json', async () => {
    writeFileSync(join(ws, 'app.json'), JSON.stringify({
      expo: { name: 'MyApp', slug: 'my-app' },
    }));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.source === 'mobile')).toBe(true);
  });

  it('detects Capacitor from package.json', async () => {
    writeFileSync(join(ws, 'package.json'), JSON.stringify({
      name: 'my-app',
      dependencies: { '@capacitor/core': '^5.0.0' },
    }));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.source === 'mobile')).toBe(true);
  });

  it('detects PWA plugin from package.json', async () => {
    writeFileSync(join(ws, 'package.json'), JSON.stringify({
      name: 'my-app',
      devDependencies: { 'next-pwa': '^5.0.0' },
    }));

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.source === 'manifest.json' && s.width === 384)).toBe(true);
  });

  it('detects sizes from HTML link tags', async () => {
    const html = `<!DOCTYPE html>
<html>
<head>
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
</head>
<body></body>
</html>`;
    writeFileSync(join(ws, 'index.html'), html);

    const sizes = await detectProjectSizes(ws);
    expect(sizes.some((s) => s.width === 96 && s.height === 96 && s.source === 'index.html')).toBe(true);
    expect(sizes.some((s) => s.width === 180 && s.height === 180)).toBe(true);
  });

  it('deduplicates sizes by width x height', async () => {
    writeFileSync(join(ws, 'manifest.json'), JSON.stringify({
      name: 'Test',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
    }));

    const sizes = await detectProjectSizes(ws);
    const matches192 = sizes.filter((s) => s.width === 192 && s.height === 192);
    expect(matches192.length).toBe(1);
  });

  it('sorts sizes from smallest to largest', async () => {
    const sizes = await detectProjectSizes(ws);
    for (let i = 1; i < sizes.length; i++) {
      const area = sizes[i].width * sizes[i].height;
      const prevArea = sizes[i - 1].width * sizes[i - 1].height;
      expect(area).toBeGreaterThanOrEqual(prevArea);
    }
  });
});

describe('autoExportDesign', () => {
  let ws: string;

  beforeEach(() => { ws = makeWorkspace(); });
  afterEach(() => { rmSync(ws, { recursive: true, force: true }); });

  it('exports logo to all detected sizes', async () => {
    const designId = 'auto-test';
    const designDir = join(ws, '.numex', 'designs', designId);
    mkdirSync(designDir, { recursive: true });

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2563eb"/></svg>';
    writeFileSync(join(designDir, 'logo.svg'), svg);
    writeFileSync(join(designDir, 'metadata.json'), JSON.stringify({
      id: designId,
      type: 'logo',
      format: 'svg',
      artifactPaths: ['logo.svg'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const result = await autoExportDesign(ws, designId);

    expect(result.designId).toBe(designId);
    expect(result.totalFiles).toBeGreaterThanOrEqual(7);
    expect(result.files[0].name).toBe('logo.svg');
    expect(result.files.some((f) => f.name.includes('favicon-16x16'))).toBe(true);
    expect(result.files.some((f) => f.name.includes('icon-512x512'))).toBe(true);

    const outputDir = join(designDir, 'auto-export');
    expect(existsSync(outputDir)).toBe(true);
    expect(existsSync(join(outputDir, 'logo.svg'))).toBe(true);
    expect(existsSync(join(outputDir, 'favicon-16x16.png'))).toBe(true);
    expect(existsSync(join(outputDir, 'icon-512x512.png'))).toBe(true);
  });

  it('includes social sizes when includeSocial is true', async () => {
    const designId = 'auto-social';
    const designDir = join(ws, '.numex', 'designs', designId);
    mkdirSync(designDir, { recursive: true });

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f00"/></svg>';
    writeFileSync(join(designDir, 'logo.svg'), svg);
    writeFileSync(join(designDir, 'metadata.json'), JSON.stringify({
      id: designId,
      type: 'logo',
      format: 'svg',
      artifactPaths: ['logo.svg'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const result = await autoExportDesign(ws, designId, { includeSocial: true });

    expect(result.files.some((f) => f.name === 'og-image.png')).toBe(true);
    expect(result.files.some((f) => f.name === 'twitter-header.png')).toBe(true);
    expect(result.files.some((f) => f.name === 'linkedin-banner.png')).toBe(true);
    expect(result.files.some((f) => f.name === 'github-social.png')).toBe(true);
    expect(result.sources).toContain('social');
  });

  it('throws for non-existent design', async () => {
    await expect(autoExportDesign(ws, 'nope')).rejects.toThrow('Design not found');
  });

  it('exports lockup and variant SVGs as PNGs', async () => {
    const designId = 'auto-subs';
    const designDir = join(ws, '.numex', 'designs', designId);
    mkdirSync(designDir, { recursive: true });

    const svgContent = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#00f"/></svg>';
    writeFileSync(join(designDir, 'logo.svg'), svgContent);
    writeFileSync(join(designDir, 'metadata.json'), JSON.stringify({
      id: designId, type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }));

    const lockupDir = join(designDir, 'lockups');
    mkdirSync(lockupDir, { recursive: true });
    writeFileSync(join(lockupDir, 'logo-horizontal.svg'), svgContent);

    const variantDir = join(designDir, 'variants');
    mkdirSync(variantDir, { recursive: true });
    writeFileSync(join(variantDir, 'logo-grayscale.svg'), svgContent);

    const result = await autoExportDesign(ws, designId);

    expect(result.files.some((f) => f.name === 'lockups/logo-horizontal.svg')).toBe(true);
    expect(result.files.some((f) => f.name === 'lockups/logo-horizontal-512x512.png')).toBe(true);
    expect(result.files.some((f) => f.name === 'lockups/logo-horizontal-256x256.png')).toBe(true);
    expect(result.files.some((f) => f.name === 'variants/logo-grayscale.svg')).toBe(true);
    expect(result.files.some((f) => f.name === 'variants/logo-grayscale-512x512.png')).toBe(true);
  });

  it('detects more sizes when project has manifest.json', async () => {
    const designId = 'auto-manifest';
    const designDir = join(ws, '.numex', 'designs', designId);
    mkdirSync(designDir, { recursive: true });

    writeFileSync(join(designDir, 'logo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#0f0"/></svg>');
    writeFileSync(join(designDir, 'metadata.json'), JSON.stringify({
      id: designId, type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }));

    writeFileSync(join(ws, 'manifest.json'), JSON.stringify({
      name: 'PWA App',
      icons: [
        { src: '/icon-256.png', sizes: '256x256', type: 'image/png' },
        { src: '/icon-384.png', sizes: '384x384', type: 'image/png' },
      ],
    }));

    const result = await autoExportDesign(ws, designId);

    expect(result.files.some((f) => f.width === 256 && f.height === 256)).toBe(true);
    expect(result.files.some((f) => f.width === 384 && f.height === 384)).toBe(true);
    expect(result.totalFiles).toBeGreaterThanOrEqual(8);
  });
});
