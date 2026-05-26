import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'fs/promises';
import {
  generateBrandGuideHtml,
  generateBrandGuideMarkdown,
  saveBrandGuide,
} from '../brand-guide-generator.js';
import type { BrandKitOutput } from '../design.service.types.js';

const mockBrandKit: BrandKitOutput = {
  palette: {
    primary: { hex: '#2563eb', name: 'Blue' },
    secondary: { hex: '#64748b', name: 'Slate' },
    accent: { hex: '#f97316', name: 'Orange' },
    neutral: { '50': '#fafafa', '100': '#f5f5f5', '500': '#6b7280', '900': '#111827' },
    success: '#22c55e',
    warning: '#eab308',
    error: '#ef4444',
    info: '#3b82f6',
  },
  typography: {
    heading: { fontFamily: 'Inter', weights: [600, 700] },
    body: { fontFamily: 'Inter', weights: [400, 500] },
    caption: { fontFamily: 'Inter', weights: [400] },
    scale: { xs: '0.75rem', sm: '0.875rem', base: '1rem', lg: '1.125rem', xl: '1.25rem' },
  },
  spacing: { unit: 'rem', scale: [0.25, 0.5, 1, 1.5, 2, 3, 4] },
  borderRadius: { sm: '0.25rem', md: '0.5rem', lg: '1rem', full: '9999px' },
  logoUsage: {
    minSize: '32px',
    clearSpace: '16px',
    donts: ['Do not stretch', 'Do not rotate'],
  },
};

describe('generateBrandGuideHtml', () => {
  it('returns valid HTML with doctype', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit);
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('</html>');
  });

  it('includes project name', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit);
    expect(html).toContain('TestProject');
  });

  it('includes color swatches with hex values', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit);
    expect(html).toContain('#2563eb');
    expect(html).toContain('#64748b');
    expect(html).toContain('#f97316');
  });

  it('includes typography info', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit);
    expect(html).toContain('Inter');
    expect(html).toContain('Heading');
    expect(html).toContain('Body');
  });

  it('embeds logo SVG when provided', () => {
    const logoSvg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>';
    const html = generateBrandGuideHtml('TestProject', mockBrandKit, logoSvg);
    expect(html).toContain(logoSvg);
  });

  it('shows "No logo provided" when logoSvgContent is omitted', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit);
    expect(html).toContain('No logo provided');
  });

  it('shows "No logo provided" when logoSvgContent is empty string', () => {
    const html = generateBrandGuideHtml('TestProject', mockBrandKit, '');
    expect(html).toContain('No logo provided');
  });
});

describe('generateBrandGuideMarkdown', () => {
  it('returns markdown with color table', () => {
    const md = generateBrandGuideMarkdown('TestProject', mockBrandKit);
    expect(md).toContain('| Primary |');
    expect(md).toContain('`#2563eb`');
    expect(md).toContain('| Secondary |');
    expect(md).toContain('`#64748b`');
    expect(md).toContain('| Accent |');
    expect(md).toContain('`#f97316`');
  });

  it('includes typography section', () => {
    const md = generateBrandGuideMarkdown('TestProject', mockBrandKit);
    expect(md).toContain('## Typography');
    expect(md).toContain('Inter');
    expect(md).toContain('| Heading |');
    expect(md).toContain('| Body |');
  });
});

vi.mock('fs/promises');
vi.mock('../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

describe('saveBrandGuide', () => {
  beforeEach(() => {
    vi.mocked(fs.mkdir).mockResolvedValue(undefined);
    vi.mocked(fs.writeFile).mockResolvedValue(undefined);
  });

  it('writes HTML and MD files to design dir and returns filenames', async () => {
    const result = await saveBrandGuide(
      '/ws',
      'design-1',
      'MyProject',
      mockBrandKit,
    );
    expect(result).toEqual(['brand-guide.html', 'brand-guide.md']);
    expect(fs.mkdir).toHaveBeenCalledWith(
      expect.stringContaining('.numex/designs/design-1'),
      { recursive: true },
    );
    expect(fs.writeFile).toHaveBeenCalledTimes(2);
  });

  it('includes logoSvg in HTML when provided', async () => {
    await saveBrandGuide('/ws', 'd1', 'P', mockBrandKit, '<svg></svg>');
    const writeCalls = vi.mocked(fs.writeFile).mock.calls;
    const htmlCall = writeCalls.find((c) => c[0].endsWith('brand-guide.html'));
    expect(htmlCall?.[1]).toContain('<svg></svg>');
  });
});
