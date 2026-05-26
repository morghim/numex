/**
 * Unit tests for Remote Fetch Service
 * Tests URL resolution, name inference, and rule summary parsing (no network).
 */

import { describe, it, expect } from 'vitest';
import {
  resolveSourceToUrl,
  inferNameFromUrl,
  inferNameFromContent,
  parseRuleSummaryForPreview,
} from '../remote-fetch.service.js';

describe('Remote Fetch Service', () => {
  describe('resolveSourceToUrl', () => {
    it('returns URL as-is for https URL', () => {
      const url = 'https://example.com/path/to/skill.md';
      expect(resolveSourceToUrl(url)).toBe(url);
    });

    it('returns URL as-is for http URL', () => {
      const url = 'http://example.com/rule.mdc';
      expect(resolveSourceToUrl(url)).toBe(url);
    });

    it('builds raw GitHub URL for owner/repo with default path', () => {
      const out = resolveSourceToUrl('owner/repo');
      expect(out).toBe('https://raw.githubusercontent.com/owner/repo/HEAD/SKILL.md');
    });

    it('builds raw GitHub URL for owner/repo/path', () => {
      const out = resolveSourceToUrl('owner/repo/docs/skill.md');
      expect(out).toBe('https://raw.githubusercontent.com/owner/repo/HEAD/docs/skill.md');
    });

    it('uses defaultPath when provided', () => {
      const out = resolveSourceToUrl('foo/bar', 'HEAD', 'rule.mdc');
      expect(out).toBe('https://raw.githubusercontent.com/foo/bar/HEAD/rule.mdc');
    });

    it('supports owner/repo@branch/path', () => {
      const out = resolveSourceToUrl('owner/repo@main/skills/ts.md');
      expect(out).toBe('https://raw.githubusercontent.com/owner/repo/main/skills/ts.md');
    });

    it('supports owner/repo@branch with default path when no path part', () => {
      const out = resolveSourceToUrl('owner/repo@main');
      expect(out).toBe('https://raw.githubusercontent.com/owner/repo/main/SKILL.md');
    });

    it('trims whitespace in source', () => {
      expect(resolveSourceToUrl('  https://example.com/skill  ')).toBe('https://example.com/skill');
    });

    it('throws for invalid source', () => {
      expect(() => resolveSourceToUrl('not-a-url')).toThrow('Invalid source');
    });
  });

  describe('inferNameFromUrl', () => {
    it('strips .md from last segment', () => {
      expect(inferNameFromUrl('https://x.com/a/b/skill.md')).toBe('skill');
    });

    it('strips .mdc from last segment', () => {
      expect(inferNameFromUrl('https://x.com/rules/ts.mdc')).toBe('ts');
    });

    it('replaces non-alphanumeric with hyphen', () => {
      expect(inferNameFromUrl('https://x.com/My Skill.md')).toMatch(/My-Skill/);
    });

    it('returns unknown for invalid URL', () => {
      expect(inferNameFromUrl('not-a-valid-url')).toBe('unknown');
    });
  });

  describe('inferNameFromContent', () => {
    it('uses first # heading as name', () => {
      const content = '# TypeScript Rules\n\nSome text';
      expect(inferNameFromContent(content, 'fallback')).toBe('TypeScript-Rules');
    });

    it('returns fallback when no # heading', () => {
      expect(inferNameFromContent('No heading here', 'default')).toBe('default');
    });
  });

  describe('parseRuleSummaryForPreview', () => {
    it('extracts description from frontmatter', () => {
      const content = `---
description: Enforce TypeScript conventions
globs: "**/*.ts"
---
# Body`;
      expect(parseRuleSummaryForPreview(content).description).toBe('Enforce TypeScript conventions');
    });

    it('returns empty when no frontmatter', () => {
      expect(parseRuleSummaryForPreview('# No frontmatter')).toEqual({});
    });

    it('extracts quoted description from frontmatter', () => {
      const content = `---
description: "Quoted value"
---
# Body`;
      expect(parseRuleSummaryForPreview(content).description).toBe('Quoted value');
    });
  });
});
