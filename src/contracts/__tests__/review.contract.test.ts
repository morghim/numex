/**
 * Tests for review.contract (parseReviewOutput, extractJsonBlock via parse)
 */
import { describe, it, expect } from 'vitest';
import {
  reviewOutputSchema,
  reviewIssueSchema,
  reviewInlineCommentSchema,
  parseReviewOutput,
} from '../review.contract.js';

describe('review.contract', () => {
  describe('reviewIssueSchema', () => {
    it('accepts valid issue with default severity', () => {
      const out = reviewIssueSchema.parse({
        file: 'src/a.ts',
        line: 10,
        description: 'Issue here',
      });
      expect(out.severity).toBe('medium');
    });

    it('accepts all severity values', () => {
      expect(reviewIssueSchema.parse({ file: 'f', line: 1, description: 'd', severity: 'low' }).severity).toBe('low');
      expect(reviewIssueSchema.parse({ file: 'f', line: 1, description: 'd', severity: 'high' }).severity).toBe('high');
      expect(reviewIssueSchema.parse({ file: 'f', line: 1, description: 'd', severity: 'critical' }).severity).toBe('critical');
    });
  });

  describe('reviewInlineCommentSchema', () => {
    it('defaults side to RIGHT', () => {
      const out = reviewInlineCommentSchema.parse({ path: 'p', line: 1, body: 'b' });
      expect(out.side).toBe('RIGHT');
    });
  });

  describe('reviewOutputSchema', () => {
    it('requires summary, recommendation, reviewBody and defaults arrays', () => {
      const out = reviewOutputSchema.parse({
        summary: 'S',
        recommendation: 'APPROVE',
        reviewBody: 'Body',
      });
      expect(out.businessLogic).toEqual([]);
      expect(out.codeQuality).toEqual([]);
      expect(out.inlineComments).toEqual([]);
    });
  });

  describe('parseReviewOutput', () => {
    it('returns null for empty string', () => {
      expect(parseReviewOutput('')).toBeNull();
    });

    it('extracts JSON from fenced block', () => {
      const raw = '```json\n{"summary":"S","recommendation":"APPROVE","reviewBody":"B"}\n```';
      const out = parseReviewOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.summary).toBe('S');
      expect(out!.recommendation).toBe('APPROVE');
    });

    it('extracts JSON from bare braces with nesting', () => {
      const raw = 'text {"summary":"S","recommendation":"COMMENT","reviewBody":"B","technical":[{"file":"f","line":1,"description":"d"}]} tail';
      const out = parseReviewOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.summary).toBe('S');
      expect(out!.technical).toHaveLength(1);
      expect(out!.technical![0].file).toBe('f');
    });

    it('extracts JSON with deeply nested object (depth loop)', () => {
      const raw = 'x {"summary":"S","recommendation":"APPROVE","reviewBody":"B","businessLogic":[{"file":"a","line":1,"description":"d"}]} y';
      const out = parseReviewOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.summary).toBe('S');
      expect(out!.recommendation).toBe('APPROVE');
    });

    it('returns null when no JSON block', () => {
      expect(parseReviewOutput('no brace')).toBeNull();
    });

    it('returns null when braces are unbalanced (depth never returns to zero)', () => {
      expect(parseReviewOutput('pre {"summary":"S","recommendation":"APPROVE","reviewBody":"unclosed')).toBeNull();
    });

    it('returns null when JSON is invalid', () => {
      expect(parseReviewOutput('```json\n{ invalid }\n```')).toBeNull();
    });

    it('returns null when parsed object fails schema', () => {
      expect(parseReviewOutput('```json\n{"summary":"S"}\n```')).toBeNull();
    });
  });
});
