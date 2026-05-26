import { describe, it, expect } from 'vitest';
import {
  auditSvgAccessibility,
  auditBrandKitAccessibility,
  suggestFixes,
} from '../accessibility-auditor.js';

const WELL_FORMED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><title>Test Logo</title><circle cx="100" cy="100" r="80" fill="#2563eb"/><text x="100" y="110" fill="#ffffff" font-size="24">Test</text></svg>`;

const mockBrandKit = {
  palette: {
    primary: { hex: '#2563eb', name: 'Blue' },
    secondary: { hex: '#64748b', name: 'Slate' },
    accent: { hex: '#f97316', name: 'Orange' },
  },
};

describe('auditSvgAccessibility', () => {
  it('detects missing viewBox', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><circle cx="100" cy="100" r="80" fill="#2563eb"/></svg>';
    const report = auditSvgAccessibility(svg);
    const viewBoxIssue = report.issues.find((i) => i.rule === 'svg-viewbox');
    expect(viewBoxIssue).toBeDefined();
    expect(viewBoxIssue!.severity).toBe('error');
  });

  it('detects missing title element', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" fill="#2563eb"/></svg>';
    const report = auditSvgAccessibility(svg);
    const titleIssue = report.issues.find((i) => i.rule === 'svg-title');
    expect(titleIssue).toBeDefined();
    expect(titleIssue!.severity).toBe('warning');
  });

  it('returns good score for well-formed SVG', () => {
    const report = auditSvgAccessibility(WELL_FORMED_SVG);
    expect(report.score).toBeGreaterThanOrEqual(50);
    expect(report.passed).toBeGreaterThan(0);
    expect(report.issues.filter((i) => i.rule === 'svg-viewbox')).toHaveLength(0);
    expect(report.issues.filter((i) => i.rule === 'svg-title')).toHaveLength(0);
  });

  it('flags low contrast colors', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><title>Low Contrast</title><rect fill="#cccccc" width="100" height="100"/><text fill="#dddddd" font-size="16">Hello</text></svg>';
    const report = auditSvgAccessibility(svg);
    const contrastIssue = report.issues.find((i) => i.rule === 'color-contrast');
    expect(contrastIssue).toBeDefined();
  });
});

describe('auditBrandKitAccessibility', () => {
  it('checks palette against white and black', () => {
    const report = auditBrandKitAccessibility(mockBrandKit);
    expect(report.contrastResults.length).toBeGreaterThanOrEqual(4);
    const backgrounds = report.contrastResults.map((r) => r.background);
    expect(backgrounds).toContain('#ffffff');
    expect(backgrounds).toContain('#000000');
  });

  it('returns report with score', () => {
    const report = auditBrandKitAccessibility(mockBrandKit);
    expect(report).toHaveProperty('score');
    expect(report).toHaveProperty('totalChecks');
    expect(report).toHaveProperty('passed');
    expect(report).toHaveProperty('issues');
    expect(report).toHaveProperty('summary');
    expect(typeof report.score).toBe('number');
  });
});

describe('suggestFixes', () => {
  it('returns array of fix suggestions', () => {
    const issues = [
      { severity: 'error' as const, rule: 'svg-viewbox', message: 'Missing viewBox', suggestion: 'Add viewBox' },
      { severity: 'warning' as const, rule: 'svg-title', message: 'Missing title', suggestion: 'Add title' },
    ];
    const fixes = suggestFixes(issues);
    expect(Array.isArray(fixes)).toBe(true);
    expect(fixes).toHaveLength(2);
    expect(fixes[0]).toContain('[MUST FIX]');
    expect(fixes[1]).toContain('[SHOULD FIX]');
  });
});
