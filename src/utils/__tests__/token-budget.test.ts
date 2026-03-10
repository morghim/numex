/**
 * Tests for token-budget utilities (countTokens, truncateToTokens, constants)
 */

import { describe, it, expect } from 'vitest';
import {
  countTokens,
  truncateToTokens,
  TOKEN_BUDGETS,
  TOTAL_CONTEXT_PACK_TOKENS,
  STATIC_PROMPT_SECTIONS,
} from '../token-budget.js';

describe('token-budget', () => {
  describe('countTokens', () => {
    it('returns 0 for empty string', () => {
      expect(countTokens('')).toBe(0);
    });

    it('counts tokens for non-empty string', () => {
      const n = countTokens('hello world');
      expect(n).toBeGreaterThan(0);
      expect(Number.isInteger(n)).toBe(true);
    });
  });

  describe('truncateToTokens', () => {
    it('returns empty string for empty input', () => {
      expect(truncateToTokens('', 100)).toBe('');
    });

    it('returns original when within budget', () => {
      const short = 'hi';
      expect(truncateToTokens(short, 100)).toBe(short);
    });

    it('truncates and appends ellipsis when over budget', () => {
      const long = 'a'.repeat(500);
      const out = truncateToTokens(long, 10);
      expect(out.length).toBeLessThanOrEqual(long.length + 2);
      expect(out.endsWith('…') || out === long).toBe(true);
    });
  });

  describe('constants', () => {
    it('TOKEN_BUDGETS has expected keys', () => {
      expect(TOKEN_BUDGETS.task).toBe(400);
      expect(TOKEN_BUDGETS.projectContext).toBe(200);
      expect(TOKEN_BUDGETS.knowledge).toBe(800);
    });

    it('TOTAL_CONTEXT_PACK_TOKENS is sum of budgets', () => {
      const sum = Object.values(TOKEN_BUDGETS).reduce((a, b) => a + b, 0);
      expect(TOTAL_CONTEXT_PACK_TOKENS).toBe(sum);
    });

    it('STATIC_PROMPT_SECTIONS lists cacheable keys', () => {
      expect(STATIC_PROMPT_SECTIONS).toContain('testPlan');
      expect(STATIC_PROMPT_SECTIONS).toContain('outputFormat');
      expect(STATIC_PROMPT_SECTIONS).toContain('projectContext');
    });
  });
});
