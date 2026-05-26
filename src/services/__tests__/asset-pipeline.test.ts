import { describe, it, expect } from 'vitest';
import {
  generatePWAManifestIcons,
  generateManifestJson,
  generateEmailHeaderHtml,
} from '../asset-pipeline.service.js';

describe('generatePWAManifestIcons', () => {
  it('returns correct number of icons for default sizes', () => {
    const icons = generatePWAManifestIcons();
    expect(icons).toHaveLength(8);
  });

  it('returns proper format for each icon', () => {
    const icons = generatePWAManifestIcons();
    for (const icon of icons) {
      expect(icon).toHaveProperty('src');
      expect(icon).toHaveProperty('sizes');
      expect(icon).toHaveProperty('type');
      expect(icon.type).toBe('image/png');
      expect(icon.src).toMatch(/^icons\/icon-\d+x\d+\.png$/);
      expect(icon.sizes).toMatch(/^\d+x\d+$/);
    }
  });
});

describe('generateManifestJson', () => {
  it('returns valid JSON string', () => {
    const icons = generatePWAManifestIcons([192, 512]);
    const json = generateManifestJson('TestApp', icons);
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('includes project name and icons', () => {
    const icons = generatePWAManifestIcons([192, 512]);
    const json = generateManifestJson('MyProject', icons);
    const parsed = JSON.parse(json);
    expect(parsed.name).toBe('MyProject');
    expect(parsed.short_name).toBe('MyProject');
    expect(parsed.icons).toHaveLength(2);
  });
});

describe('generateEmailHeaderHtml', () => {
  it('returns HTML with logo src, brand color, and project name', () => {
    const html = generateEmailHeaderHtml('https://example.com/logo.png', '#2563eb', 'MyBrand');
    expect(html).toContain('https://example.com/logo.png');
    expect(html).toContain('#2563eb');
    expect(html).toContain('MyBrand');
    expect(html).toContain('<!DOCTYPE html>');
  });
});
