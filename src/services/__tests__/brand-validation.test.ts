import { describe, it, expect } from 'vitest';
import { validateLogo, validateBrandKit, categorizeIssues, buildEnrichedFeedback } from '../brand-validation.service.js';

const MINIMAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <title>Test logo</title>
  <circle cx="100" cy="100" r="80" fill="#2563eb" />
  <text x="100" y="100" font-size="24" font-family="sans-serif" fill="#ffffff">NX</text>
</svg>`;

const BAD_SVG = `<svg width="200" height="200">
  <circle cx="100" cy="100" r="99" fill="#777777" />
  <text x="100" y="100" font-size="8" fill="#888888">T</text>
  <script>alert(1)</script>
</svg>`;

describe('validateLogo', () => {
  it('returns a high score for a well-formed SVG', () => {
    const report = validateLogo(MINIMAL_SVG);
    expect(report.score).toBeGreaterThanOrEqual(70);
    expect(report.totalChecks).toBeGreaterThan(0);
    expect(report.passed).toBeGreaterThan(0);
    expect(report.standards).toContain('WCAG 2.1');
    expect(report.standards).toContain('W3C SVG');
  });

  it('catches missing xmlns', () => {
    const noNs = '<svg width="100" height="100" viewBox="0 0 100 100"><title>T</title><circle fill="#000" /></svg>';
    const report = validateLogo(noNs);
    const issue = report.issues.find((i) => i.rule === 'xmlns');
    expect(issue).toBeDefined();
    expect(issue!.severity).toBe('error');
  });

  it('catches missing viewBox', () => {
    const noVB = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><title>T</title></svg>';
    const report = validateLogo(noVB);
    const issue = report.issues.find((i) => i.rule === 'viewBox');
    expect(issue).toBeDefined();
  });

  it('catches missing title', () => {
    const noTitle = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>';
    const report = validateLogo(noTitle);
    const issue = report.issues.find((i) => i.rule === 'title-element');
    expect(issue).toBeDefined();
  });

  it('catches script tags', () => {
    const report = validateLogo(BAD_SVG);
    const issue = report.issues.find((i) => i.rule === 'no-scripts');
    expect(issue).toBeDefined();
    expect(issue!.severity).toBe('error');
  });

  it('catches small font sizes', () => {
    const report = validateLogo(BAD_SVG);
    const issue = report.issues.find((i) => i.rule === 'text-size');
    expect(issue).toBeDefined();
  });

  it('validates brand palette compliance when provided', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <title>T</title><circle fill="#ff0000" /><text fill="#00ff00" font-size="12">X</text>
    </svg>`;
    const report = validateLogo(svg, ['#2563eb', '#ffffff']);
    const issue = report.issues.find((i) => i.rule === 'palette-compliance');
    expect(issue).toBeDefined();
  });

  it('passes palette compliance when colors match', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <title>T</title><circle fill="#2563eb" /><text fill="#ffffff" font-size="12">X</text>
    </svg>`;
    const report = validateLogo(svg, ['#2563eb', '#ffffff']);
    const issue = report.issues.find((i) => i.rule === 'palette-compliance');
    expect(issue).toBeUndefined();
  });

  it('detects too many colors', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <title>T</title>
      <circle fill="#ff0000" /><circle fill="#00ff00" />
      <circle fill="#0000ff" /><circle fill="#ffff00" />
      <circle fill="#ff00ff" /><circle fill="#00ffff" />
      <text font-size="12" fill="#112233">X</text>
    </svg>`;
    const report = validateLogo(svg);
    const issue = report.issues.find((i) => i.rule === 'color-limit');
    expect(issue).toBeDefined();
  });

  it('detects too many font families', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <title>T</title>
      <text font-family="Arial" font-size="12" fill="#000">A</text>
      <text font-family="Georgia" font-size="12" fill="#000">B</text>
      <text font-family="Courier" font-size="12" fill="#000">C</text>
    </svg>`;
    const report = validateLogo(svg);
    const issue = report.issues.find((i) => i.rule === 'font-limit');
    expect(issue).toBeDefined();
  });

  it('checks aspect ratio for non-square logos', () => {
    const widesvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="400" height="100"><title>T</title></svg>`;
    const report = validateLogo(widesvg);
    const issue = report.issues.find((i) => i.rule === 'aspect-ratio');
    expect(issue).toBeDefined();
  });

  it('produces a human-readable summary', () => {
    const report = validateLogo(MINIMAL_SVG);
    expect(report.summary).toBeTruthy();
    expect(typeof report.summary).toBe('string');
  });

  it('detects external resources', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <title>T</title>
      <image href="https://example.com/img.png" />
    </svg>`;
    const report = validateLogo(svg);
    const issue = report.issues.find((i) => i.rule === 'self-contained');
    expect(issue).toBeDefined();
  });

  it('warns about large file sizes', () => {
    const bigSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><title>T</title>${'<circle r="1" fill="#000" />'.repeat(5000)}</svg>`;
    const report = validateLogo(bigSvg);
    const issue = report.issues.find((i) => i.rule === 'file-size');
    expect(issue).toBeDefined();
  });
});

describe('validateBrandKit', () => {
  const goodKit = {
    palette: {
      primary: { hex: '#2563eb' },
      secondary: { hex: '#64748b' },
      success: '#22c55e',
      warning: '#eab308',
      error: '#ef4444',
      neutral: { '50': '#f8f', '100': '#eee', '200': '#ddd', '300': '#ccc', '400': '#bbb', '500': '#999' },
    },
    typography: {
      heading: 'Inter',
      body: 'system-ui',
      scale: { xs: '0.75rem', sm: '0.875rem', base: '1rem', lg: '1.125rem' },
    },
    spacing: { xs: 4, sm: 8, md: 16, lg: 24 },
    borderRadius: { sm: 4, md: 8, lg: 16 },
    logoUsage: { minSize: 32, clearSpace: '10%' },
  };

  it('returns high score for a complete brand kit', () => {
    const report = validateBrandKit(goodKit);
    expect(report.score).toBeGreaterThanOrEqual(80);
    expect(report.failed).toBe(0);
  });

  it('catches missing palette', () => {
    const report = validateBrandKit({});
    const issue = report.issues.find((i) => i.rule === 'palette-exists');
    expect(issue).toBeDefined();
  });

  it('catches missing typography', () => {
    const report = validateBrandKit({ palette: { primary: '#2563eb' } });
    const issue = report.issues.find((i) => i.rule === 'typography');
    expect(issue).toBeDefined();
  });

  it('catches missing semantic colors', () => {
    const report = validateBrandKit({
      palette: { primary: { hex: '#2563eb' } },
      typography: { heading: 'Inter', body: 'system-ui', scale: { xs: '1', sm: '2', base: '3', lg: '4' } },
    });
    const issue = report.issues.find((i) => i.rule === 'semantic-colors');
    expect(issue).toBeDefined();
  });

  it('catches missing logo usage guidelines', () => {
    const kit = { ...goodKit, logoUsage: undefined };
    const report = validateBrandKit(kit);
    const issue = report.issues.find((i) => i.rule === 'logo-usage');
    expect(issue).toBeDefined();
  });

  it('returns standards array', () => {
    const report = validateBrandKit(goodKit);
    expect(report.standards).toContain('Brand Guidelines');
    expect(report.standards).toContain('WCAG 2.1');
  });

  it('checks primary color contrast', () => {
    const badKit = {
      palette: { primary: { hex: '#808080' }, neutral: {}, success: '#0f0', warning: '#ff0', error: '#f00' },
      typography: { heading: 'A', body: 'B', scale: { a: 1, b: 2, c: 3, d: 4 } },
    };
    const report = validateBrandKit(badKit);
    expect(report.issues.length).toBeGreaterThan(0);
  });
});

describe('categorizeIssues', () => {
  it('separates fixable from structural issues', () => {
    const issues = [
      { severity: 'error' as const, standard: 'WCAG 2.1', rule: 'contrast-minimum', message: 'Low contrast', suggestion: 'Increase contrast' },
      { severity: 'warning' as const, standard: 'Material Design 3', rule: 'aspect-ratio', message: 'Not square', suggestion: 'Create square version' },
      { severity: 'info' as const, standard: 'Apple HIG', rule: 'scalability', message: 'Large fonts', suggestion: 'Test at small sizes' },
      { severity: 'warning' as const, standard: 'Brand Palette', rule: 'palette-compliance', message: 'Off palette', suggestion: 'Use palette' },
      { severity: 'error' as const, standard: 'W3C SVG', rule: 'no-scripts', message: 'Has scripts' },
    ];

    const { fixable, structural } = categorizeIssues(issues);

    expect(fixable.length).toBe(2);
    expect(fixable[0].rule).toBe('contrast-minimum');
    expect(fixable[1].rule).toBe('palette-compliance');

    expect(structural.length).toBe(2);
    expect(structural[0].rule).toBe('aspect-ratio');
    expect(structural[1].rule).toBe('scalability');
  });

  it('returns empty arrays when no fixable issues', () => {
    const { fixable, structural } = categorizeIssues([]);
    expect(fixable.length).toBe(0);
    expect(structural.length).toBe(0);
  });
});

describe('buildEnrichedFeedback', () => {
  const LOW_CONTRAST_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
    <rect width="200" height="200" fill="#2563eb"/>
    <text fill="#3b82f6" font-size="24">Test</text>
  </svg>`;

  it('includes specific contrast ratios for WCAG issues', () => {
    const issues = [{
      severity: 'error' as const,
      standard: 'WCAG 2.1',
      rule: 'contrast-minimum',
      message: 'Low contrast',
      suggestion: 'Increase contrast',
    }];

    const feedback = buildEnrichedFeedback(issues, LOW_CONTRAST_SVG);
    expect(feedback).toContain('4.5:1');
    expect(feedback).toContain('Failing pairs');
  });

  it('includes actual palette hex values for palette issues', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
      <rect fill="#ff0000"/><text fill="#ffffff">X</text>
    </svg>`;
    const issues = [{
      severity: 'warning' as const,
      standard: 'Brand Palette',
      rule: 'palette-compliance',
      message: 'Off palette: #ff0000',
      suggestion: 'Use palette',
    }];

    const feedback = buildEnrichedFeedback(issues, svg, ['#2563eb', '#ffffff']);
    expect(feedback).toContain('#ff0000');
    expect(feedback).toContain('#2563eb');
    expect(feedback).toContain('brand palette');
  });

  it('handles title-element rule', () => {
    const issues = [{
      severity: 'warning' as const,
      standard: 'W3C SVG',
      rule: 'title-element',
      message: 'Missing title',
      suggestion: 'Add <title>',
    }];
    const feedback = buildEnrichedFeedback(issues, '<svg></svg>');
    expect(feedback).toContain('<title>');
  });

  it('returns empty string for issues without suggestions', () => {
    const issues = [{
      severity: 'error' as const,
      standard: 'W3C SVG',
      rule: 'no-scripts',
      message: 'Has scripts',
    }];
    const feedback = buildEnrichedFeedback(issues, '<svg><script></script></svg>');
    expect(feedback).toBe('');
  });
});
