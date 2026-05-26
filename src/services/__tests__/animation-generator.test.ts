import { describe, it, expect } from 'vitest';
import { addAnimationToSvg, wrapSvgInHtmlPreview } from '../animation-generator.js';

const testSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="#f00"/></svg>';

describe('addAnimationToSvg', () => {
  it('fade-in adds keyframe with opacity', () => {
    const result = addAnimationToSvg(testSvg, { type: 'fade-in' });
    expect(result).toContain('@keyframes numex-anim');
    expect(result).toContain('opacity');
  });

  it('rotate adds rotation keyframe', () => {
    const result = addAnimationToSvg(testSvg, { type: 'rotate' });
    expect(result).toContain('rotate(360deg)');
  });

  it('bounce adds translateY keyframe', () => {
    const result = addAnimationToSvg(testSvg, { type: 'bounce' });
    expect(result).toContain('translateY');
  });

  it('pulse adds scale keyframe', () => {
    const result = addAnimationToSvg(testSvg, { type: 'pulse' });
    expect(result).toContain('scale(1.1)');
  });

  it('scale-in adds scale 0 to 1', () => {
    const result = addAnimationToSvg(testSvg, { type: 'scale-in' });
    expect(result).toContain('scale(0)');
    expect(result).toContain('scale(1)');
  });

  it('draw-path adds stroke-dasharray attributes', () => {
    const result = addAnimationToSvg(testSvg, { type: 'draw-path' });
    expect(result).toContain('stroke-dasharray="1000"');
    expect(result).toContain('stroke-dashoffset="1000"');
  });

  it('respects custom duration and delay', () => {
    const result = addAnimationToSvg(testSvg, { type: 'fade-in', duration: 2.5, delay: 0.5 });
    expect(result).toContain('2.5s');
    expect(result).toContain('0.5s');
  });

  it('infinite repeat sets iteration-count', () => {
    const result = addAnimationToSvg(testSvg, { type: 'rotate', repeat: 'infinite' });
    expect(result).toContain('infinite');
  });
});

describe('wrapSvgInHtmlPreview', () => {
  it('returns valid HTML with SVG embedded', () => {
    const html = wrapSvgInHtmlPreview(testSvg);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html');
    expect(html).toContain(testSvg);
    expect(html).toContain('SVG Preview');
  });

  it('includes custom title', () => {
    const html = wrapSvgInHtmlPreview(testSvg, 'My Logo');
    expect(html).toContain('<title>My Logo</title>');
    expect(html).toContain('My Logo');
  });
});
