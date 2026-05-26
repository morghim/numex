/**
 * Tests for token-budget fallback paths when js-tiktoken throws.
 * Uses a separate file so vi.mock is applied before token-budget loads.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('js-tiktoken', () => ({
  getEncoding: () => ({
    encode: () => {
      throw new Error('Encoder unavailable');
    },
    decode: () => '',
  }),
}));

const { countTokens, truncateToTokens } = await import('../token-budget.js');

describe('token-budget fallbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('countTokens fallback', () => {
    it('returns char-based estimate when encoder throws', () => {
      // 8 chars -> ceil(8/4) = 2 tokens
      expect(countTokens('12345678')).toBe(2);
    });

    it('returns 0 for empty string', () => {
      expect(countTokens('')).toBe(0);
    });

    it('rounds up for partial token', () => {
      expect(countTokens('ab')).toBe(1); // ceil(2/4)
    });
  });

  describe('truncateToTokens fallback', () => {
    it('truncates by chars when encoder throws and text exceeds char limit', () => {
      const text = 'a'.repeat(50);
      const out = truncateToTokens(text, 5); // charLimit = 5*4 = 20
      expect(out).toBe('a'.repeat(19) + '…');
    });

    it('returns full text when within char limit', () => {
      const text = 'short';
      const out = truncateToTokens(text, 10); // charLimit = 40
      expect(out).toBe('short');
    });

    it('returns empty string for empty input', () => {
      expect(truncateToTokens('', 100)).toBe('');
    });
  });
});
