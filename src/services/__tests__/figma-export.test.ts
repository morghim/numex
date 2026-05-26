import { describe, it, expect, vi } from 'vitest';
import {
  hexToFigmaColor,
  brandKitToFigmaStyles,
  exportToFigma,
} from '../figma-export.service.js';

const mockBrandKit = {
  palette: {
    primary: { hex: '#2563eb', name: 'Blue' },
    secondary: { hex: '#64748b', name: 'Slate' },
    accent: { hex: '#f97316', name: 'Orange' },
    neutral: { '50': '#fafafa', '500': '#6b7280', '900': '#111827' },
    success: '#22c55e',
    warning: '#eab308',
    error: '#ef4444',
    info: '#3b82f6',
  },
};

describe('hexToFigmaColor', () => {
  it("converts '#ff0000' to r:1, g:0, b:0, a:1", () => {
    const color = hexToFigmaColor('#ff0000');
    expect(color.r).toBeCloseTo(1, 2);
    expect(color.g).toBeCloseTo(0, 2);
    expect(color.b).toBeCloseTo(0, 2);
    expect(color.a).toBe(1);
  });

  it("handles '#2563eb'", () => {
    const color = hexToFigmaColor('#2563eb');
    expect(color.r).toBeCloseTo(0x25 / 255, 2);
    expect(color.g).toBeCloseTo(0x63 / 255, 2);
    expect(color.b).toBeCloseTo(0xeb / 255, 2);
    expect(color.a).toBe(1);
  });
});

describe('brandKitToFigmaStyles', () => {
  it('returns array of color styles', () => {
    const styles = brandKitToFigmaStyles(mockBrandKit);
    expect(Array.isArray(styles)).toBe(true);
    expect(styles.length).toBeGreaterThan(0);
    for (const style of styles) {
      expect(style).toHaveProperty('name');
      expect(style).toHaveProperty('color');
      expect(style.color).toHaveProperty('r');
      expect(style.color).toHaveProperty('g');
      expect(style.color).toHaveProperty('b');
      expect(style.color).toHaveProperty('a');
    }
  });

  it('includes Brand/Primary, Neutral/*, Semantic/* names', () => {
    const styles = brandKitToFigmaStyles(mockBrandKit);
    const names = styles.map((s) => s.name);
    expect(names).toContain('Brand/Primary');
    expect(names.some((n) => n.startsWith('Neutral/'))).toBe(true);
    expect(names.some((n) => n.startsWith('Semantic/'))).toBe(true);
  });
});

describe('exportToFigma', () => {
  it('returns error result when API fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    const result = await exportToFigma(mockBrandKit, {
      accessToken: 'fake-token',
      projectName: 'TestProject',
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('Network error');
    expect(result.colorsCreated).toBe(0);

    vi.unstubAllGlobals();
  });

  it('returns error result when API returns non-ok status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: () => Promise.resolve('Forbidden'),
    }));

    const result = await exportToFigma(mockBrandKit, {
      accessToken: 'bad-token',
      projectName: 'TestProject',
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('403');
    expect(result.error).toContain('Forbidden');
    expect(result.colorsCreated).toBe(0);

    vi.unstubAllGlobals();
  });

  it('returns success with fileUrl when API returns key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ key: 'abc123xyz' }),
    }));

    const result = await exportToFigma(mockBrandKit, {
      accessToken: 'token',
      projectName: 'MyApp',
    });

    expect(result.success).toBe(true);
    expect(result.fileUrl).toBe('https://www.figma.com/file/abc123xyz');
    expect(result.colorsCreated).toBeGreaterThan(0);

    vi.unstubAllGlobals();
  });

  it('returns success with undefined fileUrl when API returns no key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    }));

    const result = await exportToFigma(mockBrandKit, {
      accessToken: 'token',
      projectName: 'MyApp',
    });

    expect(result.success).toBe(true);
    expect(result.fileUrl).toBeUndefined();
    expect(result.colorsCreated).toBeGreaterThan(0);

    vi.unstubAllGlobals();
  });
});
