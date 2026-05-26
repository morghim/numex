/**
 * Unit Tests for Learning Loop Service
 * Tests pattern detection, keyword extraction, hashing, and effectiveness tracking.
 */

import { describe, it, expect } from 'vitest';
import { LearningLoopService } from '../learning-loop.service';

describe('LearningLoopService', () => {
  const service = new LearningLoopService();

  describe('extractKeywords', () => {
    it('should extract meaningful keywords from a title', () => {
      const keywords = service.extractKeywords('Fix the authentication bug in login page');
      expect(keywords).toContain('fix');
      expect(keywords).toContain('authentication');
      expect(keywords).toContain('bug');
      expect(keywords).toContain('login');
      expect(keywords).toContain('page');
    });

    it('should remove stop words', () => {
      const keywords = service.extractKeywords('Add a new feature to the system');
      expect(keywords).not.toContain('the');
      expect(keywords).not.toContain('a');
      expect(keywords).not.toContain('to');
      expect(keywords).toContain('add');
      expect(keywords).toContain('new');
      expect(keywords).toContain('feature');
      expect(keywords).toContain('system');
    });

    it('should remove short words (< 3 chars)', () => {
      const keywords = service.extractKeywords('Do it now or fix it');
      expect(keywords).not.toContain('do');
      expect(keywords).not.toContain('or');
      expect(keywords).toContain('fix');
      expect(keywords).toContain('now');
    });

    it('should deduplicate keywords', () => {
      const keywords = service.extractKeywords('fix bug fix bug fix');
      const fixCount = keywords.filter((k) => k === 'fix').length;
      expect(fixCount).toBe(1);
    });

    it('should sort keywords alphabetically', () => {
      const keywords = service.extractKeywords('zebra alpha middle beta');
      expect(keywords).toEqual(['alpha', 'beta', 'middle', 'zebra']);
    });

    it('should include description keywords', () => {
      const keywords = service.extractKeywords('Fix login', 'The authentication module has a password validation issue');
      expect(keywords).toContain('authentication');
      expect(keywords).toContain('module');
      expect(keywords).toContain('password');
      expect(keywords).toContain('validation');
    });

    it('should handle empty input', () => {
      const keywords = service.extractKeywords('');
      expect(keywords).toEqual([]);
    });

    it('should normalize to lowercase', () => {
      const keywords = service.extractKeywords('Fix AUTHENTICATION Bug');
      expect(keywords).toContain('authentication');
      expect(keywords).not.toContain('AUTHENTICATION');
    });
  });

  describe('hashKeywords', () => {
    it('should produce a deterministic hash', () => {
      const hash1 = service.hashKeywords(['alpha', 'beta', 'gamma']);
      const hash2 = service.hashKeywords(['alpha', 'beta', 'gamma']);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different keywords', () => {
      const hash1 = service.hashKeywords(['alpha', 'beta']);
      const hash2 = service.hashKeywords(['gamma', 'delta']);
      expect(hash1).not.toBe(hash2);
    });

    it('should use only top 10 keywords', () => {
      const keywords = Array.from({ length: 20 }, (_, i) => `keyword${i}`);
      const hash = service.hashKeywords(keywords);
      const hashTop10 = service.hashKeywords(keywords.slice(0, 10));
      expect(hash).toBe(hashTop10);
    });

    it('should return a 32-char hex string (MD5)', () => {
      const hash = service.hashKeywords(['test', 'keyword']);
      expect(hash).toMatch(/^[a-f0-9]{32}$/);
    });
  });

  describe('extractFilePatterns', () => {
    it('should extract file extensions', () => {
      const patterns = service.extractFilePatterns([
        'src/index.ts',
        'src/app.ts',
        'package.json',
      ]);
      expect(patterns).toContain('*.ts');
      expect(patterns).toContain('*.json');
    });

    it('should extract directories', () => {
      const patterns = service.extractFilePatterns([
        'src/services/auth.ts',
        'src/services/user.ts',
      ]);
      expect(patterns).toContain('src/services');
    });

    it('should handle empty array', () => {
      const patterns = service.extractFilePatterns([]);
      expect(patterns).toEqual([]);
    });

    it('should deduplicate patterns', () => {
      const patterns = service.extractFilePatterns([
        'src/a.ts',
        'src/b.ts',
      ]);
      const tsCount = patterns.filter((p) => p === '*.ts').length;
      expect(tsCount).toBe(1);
    });
  });
});
