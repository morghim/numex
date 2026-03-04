import { describe, it, expect } from 'vitest';
import {
  generateMockups,
  type MockupType,
} from '../mockup-generator.service.js';

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#333"/></svg>';
const BRAND = 'Acme Studio';
const PRIMARY = '#2563eb';
const SECONDARY = '#7c3aed';

const ALL_TYPES: MockupType[] = [
  'website-header',
  'business-card',
  'app-icon',
  'social-profile',
  'favicon-browser',
];

describe('generateMockups', () => {
  it('returns exactly 5 mockups', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY, SECONDARY);
    expect(results).toHaveLength(5);
  });

  it('each mockup has valid HTML with DOCTYPE', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY, SECONDARY);
    for (const m of results) {
      expect(m.html).toMatch(/^<!DOCTYPE html>/i);
      expect(m.html).toContain('</html>');
    }
  });

  it('each mockup contains the brand name', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.html).toContain(BRAND);
    }
  });

  it('each mockup contains the primary color', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.html).toContain(PRIMARY);
    }
  });

  it('every mockup type is represented', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY, SECONDARY);
    const types = results.map((m) => m.type);
    for (const t of ALL_TYPES) {
      expect(types).toContain(t);
    }
  });

  it('SVG content is embedded in each mockup', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.html).toContain(SAMPLE_SVG);
    }
  });

  it('each mockup has positive width and height', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.width).toBeGreaterThan(0);
      expect(m.height).toBeGreaterThan(0);
    }
  });

  it('each mockup has a non-empty title', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.title.length).toBeGreaterThan(0);
    }
  });

  it('works without secondaryColor', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    expect(results).toHaveLength(5);
    for (const m of results) {
      expect(m.html).toContain(PRIMARY);
    }
  });

  it('uses custom font family when provided', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY, undefined, 'Montserrat');
    for (const m of results) {
      expect(m.html).toContain("'Montserrat'");
    }
  });

  it('uses default font stack when no fontFamily provided', () => {
    const results = generateMockups(SAMPLE_SVG, BRAND, PRIMARY);
    for (const m of results) {
      expect(m.html).toContain('BlinkMacSystemFont');
      expect(m.html).not.toContain("'Montserrat'");
    }
  });
});
