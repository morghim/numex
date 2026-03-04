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
      primary_color: '#111111',
      secondary_color: '#eeeeee',
      style: 'minimal',
    });
    expect(svg).toContain('ACME');
    expect(svg).toContain('#111111');
    expect(svg).toContain('#eeeeee');
  });

  it('respects width and height', () => {
    const svg = generateLogoSvg({ width: 64, height: 64 });
    expect(svg).toMatch(/width="64"/);
    expect(svg).toMatch(/height="64"/);
  });

  it('enforces clear space by default (10% padding)', () => {
    const svg = generateLogoSvg({ width: 200, height: 200 });
    expect(svg).toContain('<svg');
    // Default clear space = 10% of min(200,200) = 20px pad
    // Circle radius = 100 - 20 = 80
    expect(svg).toContain('r="80"');
  });

  it('disabling clear space uses smaller padding', () => {
    const svg = generateLogoSvg({ width: 200, height: 200, enforceClearSpace: false });
    // Without clear space = 6% → pad = 12, r = 100 - 12 = 88
    expect(svg).toContain('r="88"');
  });

  it('shows golden-ratio grid when showGrid is true', () => {
    const svg = generateLogoSvg({ showGrid: true });
    expect(svg).toContain('golden-grid');
    expect(svg).toContain('stroke-dasharray');
  });

  it('does not show grid by default', () => {
    const svg = generateLogoSvg({});
    expect(svg).not.toContain('golden-grid');
  });

  it('snaps colors to brand palette when provided', () => {
    const svg = generateLogoSvg({
      primary_color: '#2560e0',
      style: 'minimal',
      brandPalette: ['#2563eb', '#ffffff'],
    });
    // With minimal style, the snapped color appears directly as fill
    expect(svg).toContain('#2563eb');
  });

  it('uses brand palette color even if original is different', () => {
    const svg = generateLogoSvg({
      primary_color: '#ff0000',
      style: 'minimal',
      brandPalette: ['#2563eb', '#ffffff'],
    });
    // #ff0000 is far from palette, snapToPalette returns first palette color
    expect(svg).toContain('#2563eb');
  });

  it('generates hexagon shape', () => {
    const svg = generateLogoSvg({ shape: 'hexagon' });
    expect(svg).toContain('<polygon');
    expect(svg).toContain('points=');
  });

  it('generates shield shape', () => {
    const svg = generateLogoSvg({ shape: 'shield' });
    expect(svg).toContain('<path');
    expect(svg).toContain(' d=');
  });

  it('generates diamond shape', () => {
    const svg = generateLogoSvg({ shape: 'diamond' });
    expect(svg).toContain('<polygon');
  });

  it('applies outlined style correctly', () => {
    const svg = generateLogoSvg({ style: 'outlined' });
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke=');
  });

  it('applies layered style with background icon', () => {
    const svg = generateLogoSvg({ text: 'Numex', style: 'layered' });
    expect(svg).toContain('opacity="0.15"');
  });

  it('includes title element for accessibility', () => {
    const svg = generateLogoSvg({ text: 'MyBrand' });
    expect(svg).toContain('<title>MyBrand logo</title>');
  });
});
