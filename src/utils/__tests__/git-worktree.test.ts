/**
 * Unit Tests for Git Worktree Utilities
 * Tests git worktree creation and management
 */

import path from 'path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  sanitizeBranchName,
  generateSnapshotBranchName,
  generateAgentBranchName,
  createWorktreeOnRemoteBranch,
} from '../git-worktree';

const execCommandMock = vi.fn();
const escapeShellMock = vi.fn((s: string) => `'${String(s).replace(/'/g, "'\"'\"'")}'`);

vi.mock('../shell', () => ({
  execCommand: (...args: unknown[]) => execCommandMock(...args),
  escapeShell: (s: string) => escapeShellMock(s),
}));

const fsAccessMock = vi.fn();
const fsMkdirMock = vi.fn();
const fsStatMock = vi.fn();

vi.mock('fs', () => ({
  promises: {
    access: (...args: unknown[]) => fsAccessMock(...args),
    mkdir: (...args: unknown[]) => fsMkdirMock(...args),
    stat: (...args: unknown[]) => fsStatMock(...args),
    rm: vi.fn(),
  },
}));

describe('Git Worktree Utilities', () => {
  describe('sanitizeBranchName', () => {
    it('should allow valid characters', () => {
      const valid = 'valid-branch_name/v1.0';
      expect(sanitizeBranchName(valid)).toBe(valid);
    });

    it('should replace spaces with underscores', () => {
      expect(sanitizeBranchName('my branch name')).toBe('my_branch_name');
    });

    it('should replace special characters', () => {
      expect(sanitizeBranchName('feature@#$%')).toBe('feature____');
    });

    it('should handle consecutive dots', () => {
      expect(sanitizeBranchName('feature..name')).toBe('feature_name');
    });

    it('should remove leading dots', () => {
      expect(sanitizeBranchName('.feature')).toBe('_feature');
    });

    it('should remove trailing dots', () => {
      expect(sanitizeBranchName('feature.')).toBe('feature_');
    });

    it('should handle consecutive slashes', () => {
      expect(sanitizeBranchName('feature//name')).toBe('feature/name');
    });

    it('should remove leading slashes', () => {
      expect(sanitizeBranchName('/feature')).toBe('feature');
    });

    it('should remove trailing slashes', () => {
      expect(sanitizeBranchName('feature/')).toBe('feature');
    });

    it('should limit length to 250 characters', () => {
      const longName = 'a'.repeat(300);
      expect(sanitizeBranchName(longName)).toHaveLength(250);
    });

    it('should handle mixed invalid characters', () => {
      const input = 'my@branch#name$with%invalid&chars';
      const result = sanitizeBranchName(input);
      expect(result).toBe('my_branch_name_with_invalid_chars');
    });

    it('should preserve hyphens', () => {
      expect(sanitizeBranchName('feature-branch')).toBe('feature-branch');
    });

    it('should preserve underscores', () => {
      expect(sanitizeBranchName('feature_branch')).toBe('feature_branch');
    });

    it('should preserve slashes', () => {
      expect(sanitizeBranchName('feature/branch')).toBe('feature/branch');
    });

    it('should preserve dots in middle', () => {
      expect(sanitizeBranchName('v1.0.0')).toBe('v1.0.0');
    });

    it('should handle empty string', () => {
      expect(sanitizeBranchName('')).toBe('');
    });

    it('should handle only invalid characters', () => {
      expect(sanitizeBranchName('@#$%^&*()')).toBe('_________');
    });
  });

  describe('generateSnapshotBranchName', () => {
    it('should generate snapshot branch name', () => {
      const result = generateSnapshotBranchName('owner/repo', 123, 'session-abc-123');

      expect(result).toContain('opencode/snapshot');
      expect(result).toContain('owner_repo');
      expect(result).toContain('issue123');
      expect(result).toContain('session-'); // First 8 chars
    });

    it('should sanitize repo name', () => {
      const result = generateSnapshotBranchName('owner@org/repo', 456, 'session-xyz');

      expect(result).toContain('owner_org_repo');
    });

    it('should truncate session ID', () => {
      const longSessionId = 'session-very-long-id-12345678';
      const result = generateSnapshotBranchName('owner/repo', 1, longSessionId);

      expect(result).toContain('session-'); // First 8 chars
    });

    it('should handle different issue numbers', () => {
      const result1 = generateSnapshotBranchName('owner/repo', 1, 'session-id');
      const result2 = generateSnapshotBranchName('owner/repo', 999, 'session-id');

      expect(result1).toContain('issue1');
      expect(result2).toContain('issue999');
    });

    it('should create unique names for different sessions', () => {
      const result1 = generateSnapshotBranchName('owner/repo', 123, 'aaaaaaaa-session');
      const result2 = generateSnapshotBranchName('owner/repo', 123, 'bbbbbbbb-session');

      expect(result1).not.toBe(result2);
      expect(result1).toContain('aaaaaaaa');
      expect(result2).toContain('bbbbbbbb');
    });

    it('should handle repos with hyphens', () => {
      const result = generateSnapshotBranchName('my-org/my-repo', 1, 'session');

      expect(result).toContain('my-org_my-repo');
    });
  });

  describe('generateAgentBranchName', () => {
    it('should generate agent branch name', () => {
      const result = generateAgentBranchName(
        'my-repo',
        'main',
        'agent-12345678-abcd',
        'task-87654321-xyz',
        1234567890
      );

      expect(result).toContain('opencode/agent');
      expect(result).toContain('my-repo');
      expect(result).toContain('main');
      expect(result).toContain('78-abcd'); // Last 8 of agent ID
      expect(result).toContain('21-xyz'); // Last 8 of task ID
      expect(result).toContain('1234567890');
    });

    it('should sanitize repo name', () => {
      const result = generateAgentBranchName(
        'my@repo',
        'main',
        'agent-id',
        'task-id',
        123
      );

      expect(result).toContain('my_repo');
    });

    it('should handle different agent types', () => {
      const result1 = generateAgentBranchName('repo', 'main', 'agent', 'task', 123);
      const result2 = generateAgentBranchName('repo', 'subagent', 'agent', 'task', 123);

      expect(result1).toContain('/main/');
      expect(result2).toContain('/subagent/');
    });

    it('should truncate long agent IDs', () => {
      const longAgentId = 'agent-very-long-identifier-12345678';
      const result = generateAgentBranchName('repo', 'main', longAgentId, 'task', 123);

      expect(result).toContain('12345678'); // Last 8 chars
    });

    it('should truncate long task IDs', () => {
      const longTaskId = 'task-very-long-identifier-87654321';
      const result = generateAgentBranchName('repo', 'main', 'agent', longTaskId, 123);

      expect(result).toContain('87654321'); // Last 8 chars
    });

    it('should include timestamp', () => {
      const timestamp = Date.now();
      const result = generateAgentBranchName('repo', 'main', 'agent', 'task', timestamp);

      expect(result).toContain(timestamp.toString());
    });

    it('should create unique names for different agents', () => {
      const result1 = generateAgentBranchName('repo', 'main', 'agent-aaaa', 'task', 123);
      const result2 = generateAgentBranchName('repo', 'main', 'agent-bbbb', 'task', 123);

      expect(result1).not.toBe(result2);
    });

    it('should create unique names for different tasks', () => {
      const result1 = generateAgentBranchName('repo', 'main', 'agent', 'task-aaaa', 123);
      const result2 = generateAgentBranchName('repo', 'main', 'agent', 'task-bbbb', 123);

      expect(result1).not.toBe(result2);
    });

    it('should create unique names for different timestamps', () => {
      const result1 = generateAgentBranchName('repo', 'main', 'agent', 'task', 1000);
      const result2 = generateAgentBranchName('repo', 'main', 'agent', 'task', 2000);

      expect(result1).not.toBe(result2);
    });

    it('should handle short agent IDs', () => {
      const result = generateAgentBranchName('repo', 'main', 'a1', 'task', 123);

      expect(result).toContain('a1');
    });

    it('should handle short task IDs', () => {
      const result = generateAgentBranchName('repo', 'main', 'agent', 't1', 123);

      expect(result).toContain('t1');
    });
  });

  describe('createWorktreeOnRemoteBranch', () => {
    const baseRepoPath = path.resolve(__dirname, '..', '..');
    const worktreePath = path.join(baseRepoPath, 'test-worktree-pr');

    beforeEach(() => {
      vi.clearAllMocks();
      fsAccessMock.mockImplementation((p: string) => {
        if (p === baseRepoPath) return Promise.resolve();
        return Promise.reject(new Error('ENOENT'));
      });
      fsMkdirMock.mockResolvedValue(undefined);
      fsStatMock.mockRejectedValue(new Error('ENOENT'));
    });

    describe('remote branch missing vs exists (mocked execCommand)', () => {
      it('throws with clear message when remote branch is missing (ls-remote returns empty)', async () => {
        execCommandMock.mockResolvedValueOnce({ stdout: '', stderr: '' });

        await expect(
          createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/feature-x')
        ).rejects.toThrow("Branch 'feature-x' does not exist on remote 'origin'");

        expect(execCommandMock).toHaveBeenCalledWith(
          expect.stringContaining('ls-remote'),
          expect.any(Object)
        );
        expect(execCommandMock).toHaveBeenCalledWith(
          expect.stringContaining('refs/heads/feature-x'),
          expect.any(Object)
        );
      });

      it('does not throw from remote-branch check when remote branch exists (ls-remote returns ref)', async () => {
        execCommandMock
          .mockResolvedValueOnce({ stdout: 'abc123\trefs/heads/feature\n', stderr: '' })
          .mockResolvedValue({ stdout: '', stderr: '' });

        await expect(
          createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/feature')
        ).resolves.toBeUndefined();

        const lsRemoteCall = execCommandMock.mock.calls.find((c: [string]) =>
          String(c[0]).includes('ls-remote')
        );
        expect(lsRemoteCall).toBeDefined();
        expect(lsRemoteCall![0]).toContain('refs/heads/feature');
        expect(lsRemoteCall![0]).toContain('origin');
        expect(execCommandMock).toHaveBeenCalledWith(
          expect.stringContaining('ls-remote'),
          expect.any(Object)
        );
        // Proves we passed the remote-branch check and continued (config, fetch, show-ref, worktree add)
        expect(execCommandMock.mock.calls.length).toBeGreaterThanOrEqual(2);
      });

      it('throws when ls-remote returns only whitespace (treated as branch missing)', async () => {
        execCommandMock.mockResolvedValueOnce({ stdout: '  \n\t  ', stderr: '' });

        await expect(
          createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/main')
        ).rejects.toThrow("Branch 'main' does not exist on remote 'origin'");

        expect(execCommandMock).toHaveBeenCalledWith(
          expect.stringContaining('ls-remote'),
          expect.any(Object)
        );
      });
    });

    it('throws clear error for malformed remoteBranch (no branch part)', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin')
      ).rejects.toThrow('Invalid remoteBranch: expected "remote/branch"');

      expect(execCommandMock).not.toHaveBeenCalled();
    });

    it('throws clear error when remote branch has slashes and does not exist', async () => {
      execCommandMock.mockResolvedValueOnce({ stdout: '', stderr: '' });

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/feature/foo/bar')
      ).rejects.toThrow("Branch 'feature/foo/bar' does not exist on remote 'origin'");

      expect(execCommandMock).toHaveBeenCalledWith(
        expect.stringMatching(/refs\/heads\/feature\/foo\/bar/),
        expect.any(Object)
      );
    });

    it('rethrows ls-remote errors (e.g. network) instead of masking as branch missing', async () => {
      const networkError = new Error('fatal: Could not read from remote repository.');
      execCommandMock.mockRejectedValueOnce(networkError);

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/feature')
      ).rejects.toThrow('Could not read from remote repository');

      expect(execCommandMock).toHaveBeenCalledTimes(1);
    });

    it('throws for remoteBranch with no branch part (e.g. origin/)', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/')
      ).rejects.toThrow('Invalid remoteBranch: expected "remote/branch"');
      expect(execCommandMock).not.toHaveBeenCalled();
    });

    it('throws for empty remoteBranch', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, '')
      ).rejects.toThrow('Invalid remoteBranch: expected "remote/branch", got empty or whitespace');
      expect(execCommandMock).not.toHaveBeenCalled();
    });

    it('throws for whitespace-only remoteBranch', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, '   \t  ')
      ).rejects.toThrow('Invalid remoteBranch: expected "remote/branch", got empty or whitespace');
      expect(execCommandMock).not.toHaveBeenCalled();
    });

    it('throws for remoteBranch with empty remote (e.g. /branch)', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, '/feature')
      ).rejects.toThrow('Invalid remoteBranch: remote name is empty');
      expect(execCommandMock).not.toHaveBeenCalled();
    });
  });
});
