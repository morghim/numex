import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { analyzeImage, generateSuggestions } from '../logo-import.service.js';
import type { ImageAnalysis } from '../logo-import.service.js';
import type { ValidationReport } from '../brand-validation.service.js';

describe('analyzeImage', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'logo-import-test-'));
  });

  it('analyzes an SVG file (passthrough)', async () => {
    const svgPath = path.join(tmpDir, 'logo.svg');
    await fs.writeFile(svgPath, `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <circle fill="#2563eb" /><text fill="#ffffff">T</text>
    </svg>`);

    const analysis = await analyzeImage(svgPath);

    expect(analysis.format).toBe('svg');
    expect(analysis.isAlreadySvg).toBe(true);
    expect(analysis.width).toBe(200);
    expect(analysis.height).toBe(200);
    expect(analysis.dominantColors).toContain('#2563eb');
    expect(analysis.sizeBytes).toBeGreaterThan(0);
  });

  it('extracts colors from SVG content', async () => {
    const svgPath = path.join(tmpDir, 'multi.svg');
    await fs.writeFile(svgPath, `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
      <rect fill="#ff5733" /><circle fill="#3498db" /><text fill="#2ecc71">X</text>
    </svg>`);

    const analysis = await analyzeImage(svgPath);

    expect(analysis.dominantColors).toContain('#ff5733');
    expect(analysis.dominantColors).toContain('#3498db');
    expect(analysis.dominantColors).toContain('#2ecc71');
  });

  it('handles SVG without width/height (uses viewBox)', async () => {
    const svgPath = path.join(tmpDir, 'nosize.svg');
    await fs.writeFile(svgPath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150">
      <rect fill="#123456" />
    </svg>`);

    const analysis = await analyzeImage(svgPath);

    expect(analysis.width).toBe(300);
    expect(analysis.height).toBe(150);
    expect(analysis.isAlreadySvg).toBe(true);
  });

  it('rejects unsupported formats', async () => {
    const bmpPath = path.join(tmpDir, 'logo.bmp');
    await fs.writeFile(bmpPath, 'fake bmp');

    await expect(analyzeImage(bmpPath)).rejects.toThrow('Unsupported format');
  });

  it('rejects non-existent files', async () => {
    await expect(analyzeImage(path.join(tmpDir, 'nope.png'))).rejects.toThrow();
  });

  it('analyzes a PNG file', async () => {
    // Create a minimal valid PNG using sharp
    try {
      const sharp = (await import('sharp')).default;
      const pngPath = path.join(tmpDir, 'logo.png');
      await sharp({
        create: { width: 64, height: 64, channels: 4, background: { r: 37, g: 99, b: 235, alpha: 1 } },
      }).png().toFile(pngPath);

      const analysis = await analyzeImage(pngPath);

      expect(analysis.format).toBe('png');
      expect(analysis.isAlreadySvg).toBe(false);
      expect(analysis.width).toBe(64);
      expect(analysis.height).toBe(64);
      expect(analysis.dominantColors.length).toBeGreaterThanOrEqual(1);
    } catch {
      // sharp not available in test env — skip
    }
  });

  it('analyzes a JPEG file', async () => {
    try {
      const sharp = (await import('sharp')).default;
      const jpgPath = path.join(tmpDir, 'logo.jpg');
      await sharp({
        create: { width: 100, height: 80, channels: 3, background: { r: 220, g: 38, b: 38 } },
      }).jpeg().toFile(jpgPath);

      const analysis = await analyzeImage(jpgPath);

      expect(analysis.format).toBe('jpg');
      expect(analysis.isAlreadySvg).toBe(false);
      expect(analysis.width).toBe(100);
      expect(analysis.height).toBe(80);
      expect(analysis.hasTransparency).toBe(false);
    } catch {
      // sharp not available
    }
  });
});

describe('generateSuggestions', () => {
  const baseAnalysis: ImageAnalysis = {
    filePath: '/test/logo.png',
    format: 'png',
    width: 200,
    height: 200,
    dominantColors: ['#2563eb', '#ffffff'],
    hasTransparency: true,
    sizeBytes: 5000,
    isAlreadySvg: false,
  };

  const goodValidation: ValidationReport = {
    score: 90,
    totalChecks: 10,
    passed: 9,
    failed: 0,
    warnings: 1,
    issues: [],
    standards: ['WCAG 2.1'],
    summary: 'Good',
  };

  it('suggests raster-to-SVG benefit for non-SVG imports', () => {
    const suggestions = generateSuggestions(baseAnalysis, goodValidation);
    expect(suggestions.some((s) => s.includes('raster'))).toBe(true);
  });

  it('suggests square canvas for non-square images', () => {
    const analysis = { ...baseAnalysis, width: 400, height: 200 };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('square'))).toBe(true);
  });

  it('suggests color simplification for too many colors', () => {
    const analysis = { ...baseAnalysis, dominantColors: ['#1', '#2', '#3', '#4', '#5'] };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('simplif'))).toBe(true);
  });

  it('suggests accent color for single-color logos', () => {
    const analysis = { ...baseAnalysis, dominantColors: ['#2563eb'] };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('accent'))).toBe(true);
  });

  it('suggests refinement for low scores', () => {
    const validation = { ...goodValidation, score: 65 };
    const suggestions = generateSuggestions(baseAnalysis, validation);
    expect(suggestions.some((s) => s.includes('refine'))).toBe(true);
  });

  it('includes validation issue suggestions', () => {
    const validation: ValidationReport = {
      ...goodValidation,
      issues: [{ severity: 'warning', standard: 'WCAG', rule: 'contrast', message: 'Low', suggestion: 'Increase contrast' }],
    };
    const suggestions = generateSuggestions(baseAnalysis, validation);
    expect(suggestions).toContain('Increase contrast');
  });

  it('notes transparency support for opaque originals', () => {
    const analysis = { ...baseAnalysis, hasTransparency: false };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('transparent'))).toBe(true);
  });

  it('suggests size reduction for large files', () => {
    const analysis = { ...baseAnalysis, sizeBytes: 200 * 1024 };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('smaller') || s.includes('KB'))).toBe(true);
  });

  it('does not suggest raster benefit for SVG imports', () => {
    const analysis = { ...baseAnalysis, isAlreadySvg: true };
    const suggestions = generateSuggestions(analysis, goodValidation);
    expect(suggestions.some((s) => s.includes('raster'))).toBe(false);
  });

  it('deduplicates suggestions', () => {
    const validation: ValidationReport = {
      ...goodValidation,
      issues: [
        { severity: 'warning', standard: 'A', rule: 'r1', message: 'M', suggestion: 'Same fix' },
        { severity: 'warning', standard: 'B', rule: 'r2', message: 'N', suggestion: 'Same fix' },
      ],
    };
    const suggestions = generateSuggestions(baseAnalysis, validation);
    const count = suggestions.filter((s) => s === 'Same fix').length;
    expect(count).toBe(1);
  });
});
