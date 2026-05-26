/**
 * Unit tests for learning-loop auto-rule helpers
 */
import { describe, it, expect } from 'vitest';
import {
  normalizeErrorPatternForRule,
  deriveRuleConfidence,
  deriveRulePriority,
  deriveConflictDomain,
  generateRuleContent,
} from '../learning-loop-auto-rule.js';

describe('learning-loop-auto-rule', () => {
  describe('normalizeErrorPatternForRule', () => {
    it('returns first line trimmed', () => {
      expect(normalizeErrorPatternForRule('  first line  \nsecond')).toBe('first line');
    });

    it('truncates to maxLength (default 200)', () => {
      const long = 'a'.repeat(250);
      expect(normalizeErrorPatternForRule(long)).toHaveLength(200);
    });

    it('returns null for empty or whitespace-only', () => {
      expect(normalizeErrorPatternForRule('')).toBeNull();
      expect(normalizeErrorPatternForRule('\n  \n')).toBeNull();
    });

    it('respects custom maxLength', () => {
      expect(normalizeErrorPatternForRule('hello world', 5)).toBe('hello');
    });
  });

  describe('deriveRuleConfidence', () => {
    it('uses severity base (critical highest)', () => {
      expect(deriveRuleConfidence(0, 'critical')).toBe(0.85);
      expect(deriveRuleConfidence(0, 'high')).toBe(0.75);
      expect(deriveRuleConfidence(0, 'medium')).toBe(0.65);
      expect(deriveRuleConfidence(0, 'low')).toBe(0.55);
      expect(deriveRuleConfidence(0, 'info')).toBe(0.5);
    });

    it('increases with occurrences up to 0.3 gain', () => {
      const c0 = deriveRuleConfidence(0, 'high');
      const c10 = deriveRuleConfidence(10, 'high');
      expect(c10).toBeGreaterThan(c0);
      expect(c10).toBeLessThanOrEqual(0.99);
    });

    it('caps at 0.99', () => {
      expect(deriveRuleConfidence(100, 'critical')).toBeLessThanOrEqual(0.99);
    });

    it('defaults severity to 0.55 for unknown', () => {
      expect(deriveRuleConfidence(0, 'unknown')).toBe(0.55);
    });
  });

  describe('deriveRulePriority', () => {
    it('returns higher priority for critical/high', () => {
      expect(deriveRulePriority('critical', 'bug')).toBe(95);
      expect(deriveRulePriority('high', 'bug')).toBe(85);
    });

    it('returns 70 for medium and 55 for low severity', () => {
      expect(deriveRulePriority('medium', 'bug')).toBe(70);
      expect(deriveRulePriority('low', 'other')).toBe(55);
    });

    it('returns 50 for unknown severity', () => {
      expect(deriveRulePriority('info', 'bug')).toBe(50);
      expect(deriveRulePriority('unknown', 'feature')).toBe(50);
    });

    it('boosts security issue type', () => {
      expect(deriveRulePriority('medium', 'security')).toBe(95);
    });

    it('boosts build/correctness', () => {
      expect(deriveRulePriority('high', 'build failure')).toBeGreaterThanOrEqual(80);
    });

    it('caps style/lint at 65', () => {
      expect(deriveRulePriority('high', 'lint')).toBeLessThanOrEqual(65);
    });

    it('defaults to 50 for unknown severity', () => {
      expect(deriveRulePriority('info', 'bug')).toBe(50);
      expect(deriveRulePriority('', 'other')).toBe(50);
    });
  });

  describe('deriveConflictDomain', () => {
    it('returns security for security-related type', () => {
      expect(deriveConflictDomain('security vulnerability', 'high')).toBe('security');
    });

    it('returns style for lint/style', () => {
      expect(deriveConflictDomain('lint error', 'medium')).toBe('style');
      expect(deriveConflictDomain('style', 'low')).toBe('style');
    });

    it('returns correctness otherwise', () => {
      expect(deriveConflictDomain('build', 'high')).toBe('correctness');
      expect(deriveConflictDomain('auth bug', 'critical')).toBe('security');
    });

    it('handles empty or undefined issueType', () => {
      expect(deriveConflictDomain('', 'high')).toBe('correctness');
      expect(deriveConflictDomain(undefined as any, 'medium')).toBe('correctness');
    });
  });

  describe('generateRuleContent', () => {
    it('produces frontmatter and description', () => {
      const feedback = {
        issueType: 'Missing validation',
        description: 'Add null check',
        file: 'src/auth.ts',
        severity: 'high',
      };
      const content = generateRuleContent(feedback, 3);
      expect(content).toContain('---');
      expect(content).toContain('description: Auto-generated rule - Missing validation');
      expect(content).toContain('**/*.ts');
      expect(content).toContain('# Missing validation');
      expect(content).toContain('Add null check');
      expect(content).toContain('3 PR review findings');
    });

    it('uses **/* when file is empty (no extension)', () => {
      const feedback = {
        issueType: 'Bug',
        description: 'Fix',
        file: '',
        severity: 'medium',
      };
      const content = generateRuleContent(feedback, 1);
      expect(content).toContain('**/*');
    });
  });
});
