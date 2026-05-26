import { describe, it, expect } from 'vitest';
import {
  generateDarkPalette,
  generateDarkModeCss,
} from '../dark-mode.service.js';
import chroma from 'chroma-js';

describe('generateDarkPalette', () => {
  it('produces a complete dark palette from a primary color', () => {
    const result = generateDarkPalette({ primary: '#2563eb' });
    const d = result.dark;
    expect(d.background).toBe('#121212');
    expect(d.surface).toBe('#1e1e1e');
    expect(d.primary).toBeDefined();
    expect(d.secondary).toBeDefined();
    expect(d.accent).toBeDefined();
    expect(d.text).toBeDefined();
    expect(d.textSecondary).toBeDefined();
    expect(d.border).toBeDefined();
    expect(d.error).toBeDefined();
    expect(d.success).toBeDefined();
    expect(d.warning).toBeDefined();
  });

  it('all text colors meet WCAG AA contrast on dark background', () => {
    const result = generateDarkPalette({ primary: '#2563eb' });
    const textRatio = chroma.contrast(result.dark.text, result.dark.background);
    expect(textRatio).toBeGreaterThanOrEqual(4.5);
  });

  it('primary color meets minimum contrast on dark background', () => {
    const result = generateDarkPalette({ primary: '#2563eb' });
    const ratio = chroma.contrast(result.dark.primary, result.dark.background);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  it('includes contrast report for all element pairs', () => {
    const result = generateDarkPalette({ primary: '#2563eb' });
    expect(result.contrastReport.length).toBeGreaterThanOrEqual(5);
    for (const entry of result.contrastReport) {
      expect(entry.ratio).toBeGreaterThan(0);
      expect(typeof entry.meetsAA).toBe('boolean');
      expect(typeof entry.meetsAAA).toBe('boolean');
    }
  });

  it('preserves light palette in output', () => {
    const result = generateDarkPalette({
      primary: '#2563eb',
      secondary: '#64748b',
    });
    expect(result.light.primary).toBe('#2563eb');
    expect(result.light.secondary).toBe('#64748b');
  });

  it('auto-generates secondary and accent from primary', () => {
    const result = generateDarkPalette({ primary: '#dc2626' });
    expect(result.dark.secondary).toBeDefined();
    expect(result.dark.accent).toBeDefined();
    expect(result.dark.secondary).not.toBe(result.dark.primary);
  });

  it('uses provided semantic colors', () => {
    const result = generateDarkPalette({
      primary: '#2563eb',
      error: '#b91c1c',
      success: '#15803d',
      warning: '#a16207',
    });
    expect(result.light.error).toBe('#b91c1c');
    expect(result.dark.error).toBeDefined();
    expect(result.dark.success).toBeDefined();
    expect(result.dark.warning).toBeDefined();
  });

  it('handles very dark primary color', () => {
    const result = generateDarkPalette({ primary: '#111111' });
    const ratio = chroma.contrast(result.dark.primary, result.dark.background);
    expect(ratio).toBeGreaterThanOrEqual(1);
    expect(result.dark.primary).not.toBe('#111111');
  });

  it('handles very light primary color', () => {
    const result = generateDarkPalette({ primary: '#f0f0f0' });
    expect(result.dark.primary).toBeDefined();
  });

  it('text-on-surface meets AA contrast', () => {
    const result = generateDarkPalette({ primary: '#7c3aed' });
    const pair = result.contrastReport.find((p) => p.element === 'text-on-surface');
    expect(pair).toBeDefined();
    expect(pair!.meetsAA).toBe(true);
  });
});

describe('generateDarkModeCss', () => {
  it('produces valid CSS with custom properties', () => {
    const palette = generateDarkPalette({ primary: '#2563eb' });
    const css = generateDarkModeCss(palette);

    expect(css).toContain('--color-background');
    expect(css).toContain('--color-primary');
    expect(css).toContain('--color-text');
    expect(css).toContain('--color-error');
    expect(css).toContain('--color-surface');
    expect(css).toContain('data-theme="dark"');
    expect(css).toContain('prefers-color-scheme: dark');
  });

  it('includes .dark class selector', () => {
    const palette = generateDarkPalette({ primary: '#059669' });
    const css = generateDarkModeCss(palette);
    expect(css).toContain('.dark');
  });

  it('uses actual hex values from the palette', () => {
    const palette = generateDarkPalette({ primary: '#2563eb' });
    const css = generateDarkModeCss(palette);
    expect(css).toContain(palette.dark.background);
    expect(css).toContain(palette.dark.primary);
    expect(css).toContain(palette.dark.text);
  });
});
