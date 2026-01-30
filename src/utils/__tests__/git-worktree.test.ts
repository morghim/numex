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
  worktreeExists,
  createWorktree,
  createWorktreeOnRemoteBranch,
  listWorktrees,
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

  describe('createWorktree (requireExistingBranch)', () => {
    const baseRepoPath = '/repo';
    const worktreePath = '/repo/.worktrees/agent-1';
    const branchName = 'feature/my-branch';

    beforeEach(() => {
      execCommandMock.mockReset();
      fsAccessMock.mockReset();
      fsMkdirMock.mockReset();
      fsStatMock.mockReset();
      // baseRepoPath exists; worktreePath does not (avoid cleanup path)
      fsAccessMock.mockImplementation((path: string) =>
        path === baseRepoPath ? Promise.resolve() : Promise.reject(new Error('ENOENT'))
      );
      fsMkdirMock.mockResolvedValue(undefined);
      fsStatMock.mockRejectedValue(new Error('ENOENT'));
    });

    it('throws when requireExistingBranch is true and branch does not exist locally or on origin', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch origin
        .mockResolvedValueOnce({ stdout: 'main', stderr: '' }) // rev-parse HEAD
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref refs/heads/feature/my-branch (requireExistingBranch)
        .mockRejectedValueOnce(new Error('show-ref exit 1')); // show-ref refs/remotes/origin/feature/my-branch

      await expect(
        createWorktree(baseRepoPath, worktreePath, branchName, undefined, true)
      ).rejects.toThrow("Branch 'feature/my-branch' does not exist locally or on origin.");
    });

    it('succeeds when requireExistingBranch is true and branch exists locally', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch origin
        .mockResolvedValueOnce({ stdout: 'main', stderr: '' }) // rev-parse HEAD
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // show-ref refs/heads/... (requireExistingBranch)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // show-ref refs/heads/... (branchExists)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add

      await expect(
        createWorktree(baseRepoPath, worktreePath, branchName, undefined, true)
      ).resolves.toBeUndefined();
    });

    it('succeeds when requireExistingBranch is true and branch exists on origin only', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch origin
        .mockResolvedValueOnce({ stdout: 'main', stderr: '' }) // rev-parse HEAD
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref refs/heads/... (requireExistingBranch - local missing)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // show-ref refs/remotes/origin/... (requireExistingBranch - origin exists)
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref refs/heads/... (branchExists - local still missing)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add -b from origin/branchName (no baseRef lookup when requireExistingBranch)

      await expect(
        createWorktree(baseRepoPath, worktreePath, branchName, undefined, true)
      ).resolves.toBeUndefined();

      const worktreeAddCall = execCommandMock.mock.calls.find(
        (call) => typeof call[0] === 'string' && call[0].includes('worktree add')
      );
      expect(worktreeAddCall).toBeDefined();
      expect(worktreeAddCall![0]).toContain('origin/feature/my-branch');
    });

    it('does not throw when requireExistingBranch is false and branch does not exist (default behavior)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch origin
        .mockResolvedValueOnce({ stdout: 'main', stderr: '' }) // rev-parse HEAD
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref refs/heads/... (branchExists)
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref refs/remotes/origin/main (baseRef)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add -b

      await expect(
        createWorktree(baseRepoPath, worktreePath, branchName)
      ).resolves.toBeUndefined();
    });

    it('returns early when worktree already exists (requireExistingBranch true, no branch check)', async () => {
      fsAccessMock.mockImplementation((p: string) =>
        p === baseRepoPath ? Promise.resolve() : Promise.resolve()
      );
      fsStatMock.mockResolvedValueOnce({ isFile: () => true } as ReturnType<typeof fsStatMock>);

      await expect(
        createWorktree(baseRepoPath, worktreePath, branchName, undefined, true)
      ).resolves.toBeUndefined();

      expect(execCommandMock).not.toHaveBeenCalled();
    });
  });

  describe('createWorktreeOnRemoteBranch', () => {
    const baseRepoPath = '/repo';
    const worktreePath = '/repo/.worktrees/snapshot-1';
    const remoteBranch = 'origin/feature-branch';

    beforeEach(() => {
      execCommandMock.mockReset();
      fsAccessMock.mockReset();
      fsMkdirMock.mockReset();
      fsStatMock.mockReset();
      fsAccessMock.mockResolvedValue(undefined);
      fsMkdirMock.mockResolvedValue(undefined);
      // worktreeExists: access(worktreePath) then stat(worktreePath + '/.git'); reject stat so worktree doesn't "exist"
      fsStatMock.mockRejectedValue(new Error('ENOENT'));
    });

    it('succeeds when remote branch is fetched and worktree is created', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: 'abc123\trefs/heads/feature-branch', stderr: '' }) // ls-remote (branch exists)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref (branch not local)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add -b

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch)
      ).resolves.toBeUndefined();

      expect(execCommandMock).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('ls-remote'),
        expect.any(Object)
      );
      expect(execCommandMock).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('fetch'),
        expect.any(Object)
      );
      const fetchCall = execCommandMock.mock.calls[2][0];
      expect(fetchCall).toContain('origin');
      expect(fetchCall).toContain('feature-branch');
    });

    it('uses correct ref for branch names with slashes (e.g. feature/sub-branch)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: 'abc123\trefs/heads/feature/sub-branch', stderr: '' }) // ls-remote
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch
        .mockRejectedValueOnce(new Error('show-ref exit 1')) // show-ref (branch not local)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add -b

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin/feature/sub-branch')
      ).resolves.toBeUndefined();

      const fetchCall = execCommandMock.mock.calls[2][0];
      expect(fetchCall).toContain('feature/sub-branch');
    });

    it('returns early when worktree already exists (does not call execCommand)', async () => {
      // worktreeExists: access(worktreePath) then stat(worktreePath + '/.git') returns file
      fsStatMock.mockResolvedValueOnce({ isFile: () => true });

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch)
      ).resolves.toBeUndefined();

      expect(execCommandMock).not.toHaveBeenCalled();
    });

    it('succeeds when local branch already exists (worktree add without -b)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: 'abc123\trefs/heads/feature-branch', stderr: '' }) // ls-remote
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // fetch
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // show-ref (branch exists)
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // worktree add (no -b)

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch)
      ).resolves.toBeUndefined();

      const worktreeAddCall = execCommandMock.mock.calls.find(
        (call) => typeof call[0] === 'string' && call[0].includes('worktree add')
      );
      expect(worktreeAddCall).toBeDefined();
      expect(worktreeAddCall![0]).not.toContain('worktree add -b');
    });

    it('throws when remote branch is missing (ls-remote returns empty)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockResolvedValueOnce({ stdout: '', stderr: '' }); // ls-remote (no ref = branch missing)

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch)
      ).rejects.toThrow("Branch 'feature-branch' does not exist on remote 'origin'.");

      // Assert execCommand was called with ls-remote and correct ref (mocked execCommand behavior)
      expect(execCommandMock).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('ls-remote'),
        expect.any(Object)
      );
      expect(execCommandMock.mock.calls[1][0]).toContain('refs/heads/feature-branch');
    });

    it('throws network/remote error when ls-remote fails (does not mask as branch missing)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockRejectedValueOnce(new Error('fatal: Could not read from remote repository.')); // ls-remote fails

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch)
      ).rejects.toThrow(/Could not reach remote 'origin' to verify branch \(network or remote error\)/);
    });

    it('throws network/remote error when remote does not exist (e.g. typo in remote name)', async () => {
      execCommandMock
        .mockResolvedValueOnce({ stdout: '', stderr: '' }) // configureSafeDirectory
        .mockRejectedValueOnce(
          new Error("fatal: 'badremote' does not appear to be a git repository")
        ); // ls-remote: remote not found

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'badremote/feature-branch')
      ).rejects.toThrow(/Could not reach remote 'badremote' to verify branch \(network or remote error\)/);
    });

    it('throws for malformed remoteBranch (empty or missing branch part)', async () => {
      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, 'origin')
      ).rejects.toThrow(/Invalid remoteBranch.*expected format remote\/branch/);

      await expect(
        createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, '')
      ).rejects.toThrow(/Invalid remoteBranch/);
    });
  });

  describe('worktreeExists', () => {
    beforeEach(() => {
      fsAccessMock.mockReset();
      fsStatMock.mockReset();
    });

    it('returns false when path is not accessible', async () => {
      fsAccessMock.mockRejectedValueOnce(new Error('ENOENT'));

      await expect(worktreeExists('/nonexistent')).resolves.toBe(false);
    });

    it('returns false when path exists but .git is not a file (e.g. directory)', async () => {
      fsAccessMock.mockResolvedValue(undefined);
      fsStatMock.mockResolvedValue({ isFile: () => false } as ReturnType<typeof fsStatMock>);

      await expect(worktreeExists('/repo/.worktrees/snapshot-1')).resolves.toBe(false);
    });

    it('returns false when path exists but .git stat throws', async () => {
      fsAccessMock.mockResolvedValue(undefined);
      fsStatMock.mockRejectedValue(new Error('ENOENT'));

      await expect(worktreeExists('/repo/.worktrees/snapshot-1')).resolves.toBe(false);
    });

    it('returns true when path exists and .git is a file (worktree)', async () => {
      fsAccessMock.mockResolvedValue(undefined);
      fsStatMock.mockResolvedValue({ isFile: () => true } as ReturnType<typeof fsStatMock>);

      await expect(worktreeExists('/repo/.worktrees/snapshot-1')).resolves.toBe(true);
    });
  });

  describe('listWorktrees', () => {
    it('parses porcelain output and returns worktrees with path and branch (HEAD)', async () => {
      const porcelain = [
        'worktree /repo',
        'HEAD abc123',
        '',
        'worktree /repo/.worktrees/snapshot-1',
        'HEAD def456',
      ].join('\n');
      execCommandMock.mockResolvedValueOnce({ stdout: porcelain, stderr: '' });

      const result = await listWorktrees('/repo');

      expect(execCommandMock).toHaveBeenCalledWith(
        expect.stringContaining('worktree list --porcelain'),
        expect.any(Object)
      );
      expect(result).toEqual([
        { path: '/repo', branch: 'abc123' },
        { path: '/repo/.worktrees/snapshot-1', branch: 'def456' },
      ]);
    });

    it('returns empty array when listing fails', async () => {
      execCommandMock.mockRejectedValueOnce(new Error('not a git repository'));

      const result = await listWorktrees('/nonexistent');

      expect(result).toEqual([]);
    });
  });
});
