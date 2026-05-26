import { describe, it, expect } from 'vitest';
import { generateLogoVariants, VariantType } from '../logo-variants.service.js';

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <title>Test logo</title>
  <defs>
    <linearGradient id="lg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5b8def" />
      <stop offset="100%" stop-color="#0141c3" />
    </linearGradient>
  </defs>
  <circle cx="100" cy="100" r="88" fill="url(#lg)" />
  <text x="100" y="100" fill="#ffffff" font-size="32">NX</text>
</svg>`;

describe('generateLogoVariants', () => {
  it('generates all 6 variant types by default', () => {
    const variants = generateLogoVariants(SAMPLE_SVG);
    expect(variants).toHaveLength(6);
    const types = variants.map((v) => v.type);
    expect(types).toContain('reversed');
    expect(types).toContain('monochrome-black');
    expect(types).toContain('monochrome-white');
    expect(types).toContain('grayscale');
    expect(types).toContain('dark-mode');
    expect(types).toContain('knockout');
  });

  it('generates only requested variants', () => {
    const variants = generateLogoVariants(SAMPLE_SVG, { types: ['reversed', 'grayscale'] });
    expect(variants).toHaveLength(2);
    expect(variants[0].type).toBe('reversed');
    expect(variants[1].type).toBe('grayscale');
  });

  it('reversed variant inverts colors', () => {
    const [reversed] = generateLogoVariants(SAMPLE_SVG, { types: ['reversed'] });
    expect(reversed.svg).toBeDefined();
    expect(reversed.svg).not.toBe(SAMPLE_SVG);
    expect(reversed.description).toContain('inverted');
  });

  it('monochrome-black uses only black and white', () => {
    const [mono] = generateLogoVariants(SAMPLE_SVG, { types: ['monochrome-black'] });
    expect(mono.svg).toContain('#000000');
    expect(mono.useCase).toContain('Print');
  });

  it('monochrome-white uses only black and white', () => {
    const [mono] = generateLogoVariants(SAMPLE_SVG, { types: ['monochrome-white'] });
    expect(mono.svg).toContain('#ffffff');
    expect(mono.useCase).toContain('Dark backgrounds');
  });

  it('grayscale preserves SVG structure', () => {
    const [gray] = generateLogoVariants(SAMPLE_SVG, { types: ['grayscale'] });
    expect(gray.svg).toContain('<svg');
    expect(gray.svg).toContain('</svg>');
    expect(gray.svg).toContain('viewBox');
  });

  it('dark-mode adjusts colors for dark backgrounds', () => {
    const [dark] = generateLogoVariants(SAMPLE_SVG, { types: ['dark-mode'] });
    expect(dark.svg).toBeDefined();
    expect(dark.description).toContain('dark');
  });

  it('knockout removes background fill', () => {
    const [ko] = generateLogoVariants(SAMPLE_SVG, { types: ['knockout'] });
    expect(ko.svg).toContain('fill="none"');
    expect(ko.useCase).toContain('Overlays');
  });

  it('each variant includes description and useCase', () => {
    const variants = generateLogoVariants(SAMPLE_SVG);
    for (const v of variants) {
      expect(v.description).toBeTruthy();
      expect(v.useCase).toBeTruthy();
      expect(v.svg).toContain('<svg');
    }
  });

  it('handles custom dark background color', () => {
    const [dark] = generateLogoVariants(SAMPLE_SVG, {
      types: ['dark-mode'],
      darkBackground: '#0a0a1e',
    });
    expect(dark.svg).toBeDefined();
    expect(dark.type).toBe('dark-mode');
  });

  it('handles simple SVG without gradients', () => {
    const simple = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle fill="#ff0000" /></svg>';
    const variants = generateLogoVariants(simple);
    expect(variants.length).toBe(6);
  });

  it('returns empty array for empty types list', () => {
    const variants = generateLogoVariants(SAMPLE_SVG, { types: [] });
    expect(variants).toHaveLength(0);
  });

  it('uses monochromeColor option for monochrome-black variant', () => {
    const [mono] = generateLogoVariants(SAMPLE_SVG, {
      types: ['monochrome-black'],
      monochromeColor: '#1a237e',
    });
    expect(mono.svg).toContain('#1a237e');
    expect(mono.svg).not.toContain('#000000');
  });
});
