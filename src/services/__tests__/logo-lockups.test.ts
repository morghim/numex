import { describe, it, expect } from 'vitest';
import { generateLockups, LockupType } from '../logo-lockups.service.js';

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <title>Test logo</title>
  <defs>
    <linearGradient id="lg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5b8def" />
      <stop offset="100%" stop-color="#0141c3" />
    </linearGradient>
  </defs>
  <circle cx="100" cy="100" r="88" fill="url(#lg)" />
  <text x="100" y="100" fill="#ffffff" font-size="32">ACME</text>
</svg>`;

const ALL_TYPES: LockupType[] = ['primary', 'horizontal', 'stacked', 'mark-only', 'wordmark'];

describe('generateLockups', () => {
  it('returns 5 lockups', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    expect(lockups).toHaveLength(5);
  });

  it('includes all 5 lockup types', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const types = lockups.map((l) => l.type);
    for (const t of ALL_TYPES) {
      expect(types).toContain(t);
    }
  });

  it('each lockup has correct type, dimensions, and valid SVG', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    for (const l of lockups) {
      expect(ALL_TYPES).toContain(l.type);
      expect(l.width).toBeGreaterThan(0);
      expect(l.height).toBeGreaterThan(0);
      expect(l.svg).toContain('<svg');
      expect(l.svg).toContain('xmlns');
      expect(l.svg).toContain('viewBox');
      expect(l.svg).toContain('<title>');
      expect(l.svg).toContain('</svg>');
      expect(l.description).toBeTruthy();
    }
  });

  it('mark-only has no text elements', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const markOnly = lockups.find((l) => l.type === 'mark-only')!;
    expect(markOnly.svg).not.toMatch(/<text[\s>]/i);
    expect(markOnly.width).toBe(200);
    expect(markOnly.height).toBe(200);
  });

  it('wordmark has no shape elements except a rect background', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const wordmark = lockups.find((l) => l.type === 'wordmark')!;
    expect(wordmark.svg).not.toMatch(/<circle/i);
    expect(wordmark.svg).not.toMatch(/<polygon/i);
    expect(wordmark.svg).not.toMatch(/<path/i);
    expect(wordmark.svg).toContain('<rect');
    expect(wordmark.svg).toContain('<text');
    expect(wordmark.svg).toContain('ACME');
  });

  it('horizontal has wider aspect ratio (3:1)', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const horiz = lockups.find((l) => l.type === 'horizontal')!;
    expect(horiz.width).toBe(600);
    expect(horiz.height).toBe(200);
    expect(horiz.width / horiz.height).toBe(3);
  });

  it('stacked has taller aspect ratio (1:1.2)', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const stacked = lockups.find((l) => l.type === 'stacked')!;
    expect(stacked.width).toBe(200);
    expect(stacked.height).toBe(240);
    expect(stacked.height / stacked.width).toBe(1.2);
  });

  it('primary lockup is a 1:1 square', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const primary = lockups.find((l) => l.type === 'primary')!;
    expect(primary.width).toBe(primary.height);
    expect(primary.width).toBe(200);
  });

  it('uses custom primary color when provided', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME', '#ff0000');
    const wordmark = lockups.find((l) => l.type === 'wordmark')!;
    expect(wordmark.svg).toContain('#ff0000');
    const horiz = lockups.find((l) => l.type === 'horizontal')!;
    expect(horiz.svg).toContain('#ff0000');
  });

  it('uses default color when primaryColor is omitted', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const wordmark = lockups.find((l) => l.type === 'wordmark')!;
    expect(wordmark.svg).toContain('#2563eb');
  });

  it('wordmark uses system-ui font family by default', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME');
    const wordmark = lockups.find((l) => l.type === 'wordmark')!;
    expect(wordmark.svg).toContain('system-ui');
    expect(wordmark.svg).toContain('sans-serif');
  });

  it('uses custom font family when provided', () => {
    const lockups = generateLockups(SAMPLE_SVG, 'ACME', '#2563eb', 'Inter');
    const wordmark = lockups.find((l) => l.type === 'wordmark')!;
    expect(wordmark.svg).toContain('font-family="Inter"');
    const horiz = lockups.find((l) => l.type === 'horizontal')!;
    expect(horiz.svg).toContain('font-family="Inter"');
    const stacked = lockups.find((l) => l.type === 'stacked')!;
    expect(stacked.svg).toContain('font-family="Inter"');
  });
});
