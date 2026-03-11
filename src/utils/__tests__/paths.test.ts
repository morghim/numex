/**
 * Unit Tests for Path Utilities
 * Tests path generation and manipulation functions
 */

import { describe, it, expect } from 'vitest';
import { getIssueKey, getSessionKey, generateSnapshotName, getSnapshotPath } from '../paths';
import { join } from 'path';

describe('Path Utilities', () => {
  describe('getSessionKey', () => {
    it('returns legacy issue key when workspacePath is undefined', () => {
      expect(getSessionKey('owner/repo', 42)).toBe('owner/repo#42');
    });

    it('returns workspace-scoped key when workspacePath is provided', () => {
      const key = getSessionKey('owner/repo', 42, '/home/user/my-workspace');
      expect(key).toBe('owner/repo#42#my-workspace');
    });

    it('uses workspace dir name from path', () => {
      const key = getSessionKey('a/b', 1, '/some/path/to/workspace-dir');
      expect(key).toBe('a/b#1#workspace-dir');
    });

    it('uses workspacePath when path ends with slash (pop empty)', () => {
      const key = getSessionKey('r/o', 1, '/single/');
      expect(key).toBe('r/o#1#/single/');
    });
  });

  describe('getIssueKey', () => {
    it('should generate issue key from repo and issue number', () => {
      const key = getIssueKey('owner/repo', 123);
      expect(key).toBe('owner/repo#123');
    });

    it('should handle different repos correctly', () => {
      const key1 = getIssueKey('facebook/react', 456);
      const key2 = getIssueKey('microsoft/typescript', 789);

      expect(key1).toBe('facebook/react#456');
      expect(key2).toBe('microsoft/typescript#789');
    });

    it('should handle single digit issue numbers', () => {
      const key = getIssueKey('owner/repo', 1);
      expect(key).toBe('owner/repo#1');
    });

    it('should handle large issue numbers', () => {
      const key = getIssueKey('owner/repo', 999999);
      expect(key).toBe('owner/repo#999999');
    });
  });

  describe('generateSnapshotName', () => {
    it('should generate snapshot name with repo, issue, and session', () => {
      const name = generateSnapshotName('owner/repo', 123, 'session-id-12345678-abcd');
      expect(name).toBe('owner_repo_issue123_session-'); // session-id truncated to 8 chars
    });

    it('should replace slashes in repo name with underscores', () => {
      const name = generateSnapshotName('my-org/my-repo', 456, 'abc123def456');
      expect(name).toBe('my-org_my-repo_issue456_abc123de');
    });

    it('should truncate session ID to 8 characters', () => {
      const longSession = 'verylongsessionid12345678901234567890';
      const name = generateSnapshotName('owner/repo', 1, longSession);
      
      // Check that session ID is truncated
      expect(name).toContain('_verylong');
      expect(name.split('_')[3]).toHaveLength(8);
    });

    it('should handle short session IDs', () => {
      const name = generateSnapshotName('owner/repo', 100, 'short');
      expect(name).toBe('owner_repo_issue100_short');
    });

    it('should create unique names for different issues', () => {
      const sessionId = 'same-session-id';
      const name1 = generateSnapshotName('owner/repo', 1, sessionId);
      const name2 = generateSnapshotName('owner/repo', 2, sessionId);

      expect(name1).not.toBe(name2);
      expect(name1).toContain('issue1');
      expect(name2).toContain('issue2');
    });

    it('should create unique names for different sessions', () => {
      const repo = 'owner/repo';
      const issue = 123;
      const name1 = generateSnapshotName(repo, issue, 'aaa-session-id');
      const name2 = generateSnapshotName(repo, issue, 'bbb-session-id');

      expect(name1).not.toBe(name2);
      expect(name1).toContain('aaa-sess');
      expect(name2).toContain('bbb-sess');
    });
  });

  describe('getSnapshotPath', () => {
    it('should generate full snapshot path', () => {
      const snapshotsDir = '/path/to/snapshots';
      const path = getSnapshotPath(snapshotsDir, 'owner/repo', 123, 'session-abc');

      expect(path).toBe(join(snapshotsDir, 'owner_repo_issue123_session-'));
    });

    it('should use correct directory separator', () => {
      const snapshotsDir = '/base/snapshots';
      const path = getSnapshotPath(snapshotsDir, 'test/repo', 1, 'sid');

      // join() will use platform-specific separator
      expect(path).toContain('snapshots');
      expect(path).toContain('test_repo_issue1_sid');
    });

    it('should handle different base directories', () => {
      const path1 = getSnapshotPath('/dir1/snapshots', 'owner/repo', 100, 'session-id');
      const path2 = getSnapshotPath('/dir2/snapshots', 'owner/repo', 100, 'session-id');

      expect(path1).toContain('/dir1/snapshots');
      expect(path2).toContain('/dir2/snapshots');
      expect(path1).not.toBe(path2);
    });

    it('should generate complete path with all components', () => {
      const snapshotsDir = '/workspace/.opencode/snapshots';
      const repo = 'facebook/react';
      const issueNum = 42;
      const sessionId = 'abc123def456';

      const path = getSnapshotPath(snapshotsDir, repo, issueNum, sessionId);
      
      expect(path).toContain(snapshotsDir);
      expect(path).toContain('facebook_react');
      expect(path).toContain('issue42');
      expect(path).toContain('abc123de');
    });
  });
});
