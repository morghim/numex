import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import {
  scanBrandAssets,
  extractColorsFromSvg,
  extractColorsFromPng,
} from '../brand-scanner.service.js';

const sharpBehavior = vi.hoisted(() => ({
  current: 'success' as 'success' | 'throw',
}));
vi.mock('sharp', () => ({
  default: () => {
    if (sharpBehavior.current === 'throw') {
      throw new Error('sharp not available');
    }
    return {
      stats: () =>
        Promise.resolve({
          channels: [{ mean: 100 }, { mean: 150 }, { mean: 200 }],
          dominant: { r: 50, g: 100, b: 200 },
        }),
    };
  },
}));

function makeWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'brand-scan-'));
}

describe('extractColorsFromSvg', () => {
  it('extracts hex colors from SVG fill attributes', () => {
    const svg = '<svg><circle fill="#2563eb"/><rect fill="#1e40af"/></svg>';
    const colors = extractColorsFromSvg(svg);
    expect(colors).toContain('#2563eb');
    expect(colors).toContain('#1e40af');
  });

  it('extracts colors from stroke attributes', () => {
    const svg = '<svg><path stroke="#f59e0b"/></svg>';
    const colors = extractColorsFromSvg(svg);
    expect(colors).toContain('#f59e0b');
  });

  it('extracts rgb() colors and converts to hex', () => {
    const svg = '<svg><circle fill="rgb(37, 99, 235)"/></svg>';
    const colors = extractColorsFromSvg(svg);
    expect(colors).toContain('#2563eb');
  });

  it('filters out pure black and white', () => {
    const svg = '<svg><circle fill="#000000"/><rect fill="#ffffff"/><path fill="#2563eb"/></svg>';
    const colors = extractColorsFromSvg(svg);
    expect(colors).not.toContain('#000000');
    expect(colors).not.toContain('#ffffff');
    expect(colors).toContain('#2563eb');
  });

  it('deduplicates colors', () => {
    const svg = '<svg><circle fill="#2563eb"/><rect fill="#2563eb"/></svg>';
    const colors = extractColorsFromSvg(svg);
    const count = colors.filter((c) => c === '#2563eb').length;
    expect(count).toBe(1);
  });

  it('normalizes 3-digit hex to 6-digit', () => {
    const svg = '<svg><circle fill="#f00"/></svg>';
    const colors = extractColorsFromSvg(svg);
    expect(colors).toContain('#ff0000');
  });

  it('limits to 10 colors max', () => {
    const fills = Array.from({ length: 15 }, (_, i) => {
      const hex = (i * 17 + 10).toString(16).padStart(2, '0');
      return `<circle fill="#${hex}${hex}${hex}"/>`;
    }).join('');
    const svg = `<svg>${fills}</svg>`;
    const colors = extractColorsFromSvg(svg);
    expect(colors.length).toBeLessThanOrEqual(10);
  });
});

describe('extractColorsFromPng', () => {
  it('returns colors from sharp stats (channels and dominant)', async () => {
    sharpBehavior.current = 'success';
    const colors = await extractColorsFromPng('/tmp/any.png');
    expect(Array.isArray(colors)).toBe(true);
    expect(colors.length).toBeGreaterThan(0);
  });

  it('returns empty array when sharp throws', async () => {
    sharpBehavior.current = 'throw';
    const colors = await extractColorsFromPng('/nonexistent.png');
    expect(colors).toEqual([]);
  });
});

describe('scanBrandAssets', () => {
  let ws: string;

  beforeEach(() => { ws = makeWorkspace(); });
  afterEach(() => { rmSync(ws, { recursive: true, force: true }); });

  it('returns empty result for workspace with no brand files', async () => {
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(0);
    expect(result.dominantColors.length).toBe(0);
    expect(result.hasLogo).toBe(false);
    expect(result.hasFavicon).toBe(false);
  });

  it('detects logo.svg in root', async () => {
    writeFileSync(join(ws, 'logo.svg'), '<svg><circle fill="#2563eb"/></svg>');
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(1);
    expect(result.assets[0].format).toBe('svg');
    expect(result.assets[0].colors).toContain('#2563eb');
    expect(result.hasLogo).toBe(true);
  });

  it('detects favicon.ico in public/', async () => {
    mkdirSync(join(ws, 'public'), { recursive: true });
    writeFileSync(join(ws, 'public', 'favicon.ico'), Buffer.alloc(100));
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(1);
    expect(result.assets[0].format).toBe('ico');
    expect(result.hasFavicon).toBe(true);
  });

  it('detects brand.png in src/assets/', async () => {
    mkdirSync(join(ws, 'src', 'assets'), { recursive: true });
    writeFileSync(join(ws, 'src', 'assets', 'brand.png'), Buffer.alloc(50));
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(1);
    expect(result.assets[0].format).toBe('png');
  });

  it('detects multiple brand files across directories', async () => {
    writeFileSync(join(ws, 'logo.svg'), '<svg><circle fill="#ff5733"/></svg>');
    mkdirSync(join(ws, 'public'), { recursive: true });
    writeFileSync(join(ws, 'public', 'favicon.ico'), Buffer.alloc(32));
    writeFileSync(join(ws, 'public', 'logo.png'), Buffer.alloc(64));

    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(3);
    expect(result.hasLogo).toBe(true);
    expect(result.hasFavicon).toBe(true);
  });

  it('extracts dominant colors across all SVG assets', async () => {
    writeFileSync(join(ws, 'logo.svg'), '<svg><circle fill="#2563eb"/><rect fill="#f59e0b"/></svg>');
    mkdirSync(join(ws, 'public'), { recursive: true });
    writeFileSync(join(ws, 'public', 'icon.svg'), '<svg><circle fill="#2563eb"/></svg>');

    const result = await scanBrandAssets(ws);
    expect(result.dominantColors).toContain('#2563eb');
    expect(result.dominantColors[0]).toBe('#2563eb');
  });

  it('detects apple-touch-icon files', async () => {
    mkdirSync(join(ws, 'public'), { recursive: true });
    writeFileSync(join(ws, 'public', 'apple-touch-icon.png'), Buffer.alloc(100));
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(1);
    expect(result.assets[0].relativePath).toContain('apple-touch-icon');
  });

  it('ignores non-brand image files', async () => {
    writeFileSync(join(ws, 'photo.png'), Buffer.alloc(100));
    writeFileSync(join(ws, 'background.jpg'), Buffer.alloc(100));
    writeFileSync(join(ws, 'screenshot.webp'), Buffer.alloc(100));

    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(0);
  });

  it('returns empty result when workspace path is a file (readdir throws)', async () => {
    const filePath = join(ws, 'file.txt');
    writeFileSync(filePath, 'x');
    const result = await scanBrandAssets(filePath);
    expect(result.assets.length).toBe(0);
    expect(result.dominantColors.length).toBe(0);
  });

  it('skips entry when stat throws (e.g. broken symlink)', async () => {
    mkdirSync(join(ws, 'public'), { recursive: true });
    const brokenTarget = join(ws, 'public', 'nonexistent.png');
    symlinkSync(brokenTarget, join(ws, 'public', 'logo.png'));
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(0);
  });

  it('extracts colors from PNG when sharp is available', async () => {
    sharpBehavior.current = 'success';
    mkdirSync(join(ws, 'public'), { recursive: true });
    writeFileSync(join(ws, 'public', 'logo.png'), Buffer.alloc(100));
    const result = await scanBrandAssets(ws);
    expect(result.assets.length).toBe(1);
    expect(result.assets[0].format).toBe('png');
    expect(result.assets[0].colors.length).toBeGreaterThan(0);
    expect(result.dominantColors.length).toBeGreaterThan(0);
  });
});
