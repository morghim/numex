/**
 * Unit Tests for Command Run Service
 * Tests command tracking and idempotency
 */

import { describe, it, expect } from 'vitest';
import { buildCommandKey, getCommandKeyCommand } from '../command-run.service';

describe('Command Run Service', () => {
  describe('buildCommandKey', () => {
    it('should build command key from components', () => {
      const key = buildCommandKey('owner/repo', 'issue', 123, 'start-task');

      expect(key).toBe('owner/repo:issue:123:start-task');
    });

    it('should handle different target types', () => {
      const issueKey = buildCommandKey('owner/repo', 'issue', 123, 'start-task');
      const prKey = buildCommandKey('owner/repo', 'pull_request', 456, 'review');

      expect(issueKey).toContain(':issue:');
      expect(prKey).toContain(':pull_request:');
    });

    it('should handle different command types', () => {
      const startKey = buildCommandKey('owner/repo', 'issue', 123, 'start-task');
      const reviewKey = buildCommandKey('owner/repo', 'pull_request', 123, 'review');
      const analyzeKey = buildCommandKey('owner/repo', 'issue', 123, 'analyze');

      expect(startKey).toContain(':start-task');
      expect(reviewKey).toContain(':review');
      expect(analyzeKey).toContain(':analyze');
    });

    it('should create unique keys for different repos', () => {
      const key1 = buildCommandKey('owner1/repo1', 'issue', 123, 'start-task');
      const key2 = buildCommandKey('owner2/repo2', 'issue', 123, 'start-task');

      expect(key1).not.toBe(key2);
      expect(key1).toContain('owner1/repo1');
      expect(key2).toContain('owner2/repo2');
    });

    it('should create unique keys for different issue numbers', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, 'start-task');
      const key2 = buildCommandKey('owner/repo', 'issue', 456, 'start-task');

      expect(key1).not.toBe(key2);
      expect(key1).toContain(':123:');
      expect(key2).toContain(':456:');
    });

    it('should create unique keys for different commands', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, 'start-task');
      const key2 = buildCommandKey('owner/repo', 'issue', 123, 'review');

      expect(key1).not.toBe(key2);
    });

    it('should handle repos with slashes', () => {
      const key = buildCommandKey('organization/my-repo', 'issue', 1, 'start-task');

      expect(key).toBe('organization/my-repo:issue:1:start-task');
    });

    it('should handle single digit issue numbers', () => {
      const key = buildCommandKey('owner/repo', 'issue', 1, 'start-task');

      expect(key).toContain(':1:');
    });

    it('should handle large issue numbers', () => {
      const key = buildCommandKey('owner/repo', 'issue', 999999, 'start-task');

      expect(key).toContain(':999999:');
    });

    it('should be deterministic for same inputs', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, 'start-task');
      const key2 = buildCommandKey('owner/repo', 'issue', 123, 'start-task');

      expect(key1).toBe(key2);
    });

    it('should handle hyphens in repo names', () => {
      const key = buildCommandKey('my-org/my-repo-name', 'pull_request', 42, 'review');

      expect(key).toBe('my-org/my-repo-name:pull_request:42:review');
    });

    it('should handle underscores in commands', () => {
      const key = buildCommandKey('owner/repo', 'issue', 123, 'start_task_flow');

      expect(key).toContain(':start_task_flow');
    });
  });

  describe('getCommandKeyCommand (Issue #90 idempotency)', () => {
    it('should return /plan for /proceed-to-plan so both share the same command-run key', () => {
      expect(getCommandKeyCommand('/proceed-to-plan')).toBe('/plan');
    });

    it('should return /plan unchanged for /plan', () => {
      expect(getCommandKeyCommand('/plan')).toBe('/plan');
    });

    it('should return other commands unchanged', () => {
      expect(getCommandKeyCommand('/review')).toBe('/review');
      expect(getCommandKeyCommand('/fix')).toBe('/fix');
    });
  });
});
