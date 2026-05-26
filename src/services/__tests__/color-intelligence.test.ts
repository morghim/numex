import { describe, it, expect } from 'vitest';
import {
  generateHarmoniousPalette,
  checkContrast,
  generateNeutralScale,
  suggestAccessiblePair,
} from '../color-intelligence.service.js';

describe('generateHarmoniousPalette', () => {
  it('returns 5 colors with default options', () => {
    const result = generateHarmoniousPalette({});
    expect(result.colors).toHaveLength(5);
  });

  it('returns colors and contrastPairs for complementary harmony', () => {
    const result = generateHarmoniousPalette({ harmony: 'complementary' });
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
    expect(result.contrastPairs.length).toBeGreaterThan(0);
    expect(result.harmony).toBe('complementary');
    for (const pair of result.contrastPairs) {
      expect(pair).toHaveProperty('ratio');
      expect(pair).toHaveProperty('wcagAA');
      expect(pair).toHaveProperty('wcagAAA');
    }
  });

  it('generates analogous harmony', () => {
    const result = generateHarmoniousPalette({ harmony: 'analogous' });
    expect(result.harmony).toBe('analogous');
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
  });

  it('generates triadic harmony', () => {
    const result = generateHarmoniousPalette({ harmony: 'triadic' });
    expect(result.harmony).toBe('triadic');
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
  });

  it('generates tetradic harmony', () => {
    const result = generateHarmoniousPalette({ harmony: 'tetradic' });
    expect(result.harmony).toBe('tetradic');
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
  });

  it('generates split-complementary harmony', () => {
    const result = generateHarmoniousPalette({ harmony: 'split-complementary' });
    expect(result.harmony).toBe('split-complementary');
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
  });

  it('uses custom count and scales when count > key colors', () => {
    const result = generateHarmoniousPalette({ harmony: 'complementary', count: 10 });
    expect(result.colors).toHaveLength(10);
    expect(result.harmony).toBe('complementary');
  });

  it('clamps count between 2 and 20', () => {
    expect(generateHarmoniousPalette({ count: 1 }).colors.length).toBe(2);
    expect(generateHarmoniousPalette({ count: 25 }).colors.length).toBe(20);
  });

  it('uses custom baseColor #ff0000', () => {
    const result = generateHarmoniousPalette({ baseColor: '#ff0000' });
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
    const hexes = result.colors.map((c) => c.hex.toLowerCase());
    const hasReddish = hexes.some((h) => {
      const r = parseInt(h.slice(1, 3), 16);
      return r > 200;
    });
    expect(hasReddish).toBe(true);
  });

  it('uses default complementary-like hues when harmony is unknown', () => {
    const result = generateHarmoniousPalette({
      baseColor: '#2563eb',
      harmony: 'unknown' as 'complementary',
    });
    expect(result.colors.length).toBeGreaterThanOrEqual(2);
    expect(result.harmony).toBe('unknown');
  });
});

describe('checkContrast', () => {
  it('returns ~21 ratio with wcagAA and wcagAAA true for black on white', () => {
    const result = checkContrast('#000000', '#ffffff');
    expect(result.ratio).toBe(21);
    expect(result.wcagAA).toBe(true);
    expect(result.wcagAAA).toBe(true);
  });

  it('returns low ratio with wcagAA false for similar colors', () => {
    const result = checkContrast('#cccccc', '#dddddd');
    expect(result.ratio).toBeLessThan(4.5);
    expect(result.wcagAA).toBe(false);
  });
});

describe('generateNeutralScale', () => {
  it('returns 10 shades with keys 50 through 900', () => {
    const scale = generateNeutralScale();
    const keys = Object.keys(scale);
    expect(keys).toHaveLength(10);
    expect(keys).toEqual(
      expect.arrayContaining(['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']),
    );
  });

  it('returns tinted neutral scale when baseHue is provided', () => {
    const plain = generateNeutralScale();
    const tinted = generateNeutralScale(220);
    expect(Object.keys(tinted)).toHaveLength(10);
    const plainMid = plain['500'];
    const tintedMid = tinted['500'];
    expect(tintedMid).not.toBe(plainMid);
  });
});

describe('suggestAccessiblePair', () => {
  it('returns dark color (black) for white background', () => {
    const result = suggestAccessiblePair('#ffffff');
    expect(result).toBe('#000000');
  });

  it('returns light color (white) for black background', () => {
    const result = suggestAccessiblePair('#000000');
    expect(result).toBe('#ffffff');
  });

  it('returns darkened variant when background is light but not white', () => {
    const result = suggestAccessiblePair('#f0f0f0');
    expect(['#000000', '#ffffff']).toContain(result);
  });

  it('returns a hex when contrast requires darken/brighten path for mid tone', () => {
    const result = suggestAccessiblePair('#808080');
    expect(result).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('returns black or white when neither darken nor brighten gives sufficient contrast', () => {
    const result = suggestAccessiblePair('#4a4a4a');
    expect(['#000000', '#ffffff']).toContain(result);
  });
});
