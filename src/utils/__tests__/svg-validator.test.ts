/**
 * SVG Validator tests: extraction, validation, sanitization.
 */

import { describe, it, expect } from 'vitest';
import {
  extractSvgFromResponse,
  validateSvg,
  sanitizeSvg,
  ensureXmlns,
  processAgentSvgResponse,
} from '../svg-validator.js';

const VALID_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <circle cx="100" cy="100" r="80" fill="#2563eb" />
  <text x="100" y="100" text-anchor="middle" fill="#fff">Logo</text>
</svg>`;

describe('extractSvgFromResponse', () => {
  it('extracts from ```svg code fence', () => {
    const response = `Here is the logo:\n\`\`\`svg\n${VALID_SVG}\n\`\`\`\n\nLooks great!`;
    const result = extractSvgFromResponse(response);
    expect(result).toContain('<svg');
    expect(result).toContain('</svg>');
  });

  it('extracts from ```xml code fence', () => {
    const response = `\`\`\`xml\n${VALID_SVG}\n\`\`\``;
    const result = extractSvgFromResponse(response);
    expect(result).toContain('<svg');
  });

  it('extracts raw SVG without code fence', () => {
    const result = extractSvgFromResponse(VALID_SVG);
    expect(result).toContain('<svg');
  });

  it('extracts SVG with <?xml?> preamble', () => {
    const withPreamble = `<?xml version="1.0" encoding="UTF-8"?>\n${VALID_SVG}`;
    const result = extractSvgFromResponse(withPreamble);
    expect(result).toContain('<?xml');
    expect(result).toContain('<svg');
  });

  it('returns null when no SVG present', () => {
    const result = extractSvgFromResponse('This is just plain text with no SVG');
    expect(result).toBeNull();
  });

  it('extracts from other fenced block (e.g. html) containing svg', () => {
    const response = '```html\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>\n```';
    const result = extractSvgFromResponse(response);
    expect(result).toContain('<svg');
    expect(result).toContain('<circle');
  });
});

describe('validateSvg', () => {
  it('validates well-formed SVG', () => {
    const result = validateSvg(VALID_SVG);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects empty input', () => {
    const result = validateSvg('');
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Empty SVG content');
  });

  it('rejects missing <svg> tag', () => {
    const result = validateSvg('<div>not svg</div>');
    expect(result.valid).toBe(false);
  });

  it('warns about missing xmlns', () => {
    const noXmlns = '<svg width="100" height="100" viewBox="0 0 100 100"><rect /></svg>';
    const result = validateSvg(noXmlns);
    expect(result.valid).toBe(true);
    expect(result.errors.some((e) => e.includes('xmlns'))).toBe(true);
  });

  it('adds error when tags are unbalanced', () => {
    const unbalanced = '<svg xmlns="http://www.w3.org/2000/svg"><g><path d="M0 0"/></svg>';
    const result = validateSvg(unbalanced);
    expect(result.errors.some((e) => e.includes('unbalanced') && e.includes('opening'))).toBe(true);
  });

  it('adds error when missing viewBox and missing width/height', () => {
    const noViewBoxNoSize = '<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>';
    const result = validateSvg(noViewBoxNoSize);
    expect(result.errors.some((e) => e.includes('viewBox') || e.includes('width') || e.includes('height'))).toBe(true);
  });

  it('accepts SVG with only viewBox (no width/height)', () => {
    const viewBoxOnly = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle r="10"/></svg>';
    const result = validateSvg(viewBoxOnly);
    expect(result.valid).toBe(true);
    expect(result.errors.some((e) => e.includes('viewBox') && e.includes('width'))).toBe(false);
  });

  it('reports unbalanced tags and includes self-closing count in message', () => {
    const unbalanced = '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>';
    const result = validateSvg(unbalanced);
    const unbalancedMsg = result.errors.find((e) => e.includes('unbalanced'));
    expect(unbalancedMsg).toBeDefined();
    expect(unbalancedMsg).toMatch(/self-closing|opening|closing/);
  });
});

describe('sanitizeSvg', () => {
  it('removes script tags', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")</script><circle r="10"/></svg>`;
    const result = sanitizeSvg(dirty);
    expect(result).not.toContain('<script');
    expect(result).toContain('<circle');
  });

  it('removes event handler attributes', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg"><circle onload="alert(1)" r="10"/></svg>`;
    const result = sanitizeSvg(dirty);
    expect(result).not.toContain('onload');
  });

  it('removes external href links', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.com/img.png"/></svg>`;
    const result = sanitizeSvg(dirty);
    expect(result).not.toContain('https://evil.com');
  });
});

describe('ensureXmlns', () => {
  it('adds xmlns when missing', () => {
    const noXmlns = '<svg width="100">';
    const result = ensureXmlns(noXmlns);
    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it('does not duplicate xmlns', () => {
    const result = ensureXmlns(VALID_SVG);
    const count = (result.match(/xmlns=/g) || []).length;
    expect(count).toBe(1);
  });
});

describe('processAgentSvgResponse', () => {
  it('full pipeline: extracts, validates, sanitizes', () => {
    const response = `Here is your logo:\n\`\`\`svg\n${VALID_SVG}\n\`\`\``;
    const result = processAgentSvgResponse(response);
    expect(result).toContain('<svg');
    expect(result).toContain('xmlns=');
  });

  it('throws when no SVG found', () => {
    expect(() => processAgentSvgResponse('no svg here')).toThrow('No SVG content found');
  });

  it('throws on invalid SVG with error message including validation errors', () => {
    const badSvg = '```svg\n<svg>\n```';
    expect(() => processAgentSvgResponse(badSvg)).toThrow(/Invalid SVG/);
    try {
      processAgentSvgResponse(badSvg);
    } catch (e: any) {
      expect(e.message).toContain('Invalid SVG');
      expect(e.message).toMatch(/Missing|error/i);
    }
  });
});
