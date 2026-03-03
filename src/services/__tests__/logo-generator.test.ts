/**
 * Logo generator: deterministic SVG output.
 */

import { describe, it, expect } from 'vitest';
import { generateLogoSvg } from '../logo-generator.js';

describe('logo-generator', () => {
  it('returns SVG string with defaults', () => {
    const svg = generateLogoSvg({});
    expect(svg).toContain('<?xml');
    expect(svg).toContain('<svg');
    expect(svg).toContain('Logo');
    expect(svg).toContain('circle');
  });

  it('uses shape circle', () => {
    const svg = generateLogoSvg({ shape: 'circle' });
    expect(svg).toContain('<circle');
  });

  it('uses shape square', () => {
    const svg = generateLogoSvg({ shape: 'square' });
    expect(svg).toContain('<rect');
  });

  it('uses shape rounded', () => {
    const svg = generateLogoSvg({ shape: 'rounded' });
    expect(svg).toContain('<rect');
    expect(svg).toContain('rx=');
  });

  it('uses custom text and colors', () => {
    const svg = generateLogoSvg({
      text: 'ACME',
      primary_color: '#111',
      secondary_color: '#eee',
    });
    expect(svg).toContain('ACME');
    expect(svg).toContain('#111');
    expect(svg).toContain('#eee');
  });

  it('respects width and height', () => {
    const svg = generateLogoSvg({ width: 64, height: 64 });
    expect(svg).toMatch(/width="64"/);
    expect(svg).toMatch(/height="64"/);
  });
});
