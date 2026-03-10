/**
 * Tests for PR lookup: getPRNumberByHeadBranch, mergePullRequest.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockExecCommand = vi.fn();
vi.mock('../../../utils/shell.js', () => ({
  execCommand: (...args: unknown[]) => mockExecCommand(...args),
}));
vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { getPRNumberByHeadBranch, mergePullRequest } from '../pr-lookup.js';

describe('getPRNumberByHeadBranch', () => {
  beforeEach(() => {
    mockExecCommand.mockReset();
  });

  it('returns null when headBranch is empty', async () => {
    expect(await getPRNumberByHeadBranch('owner/repo', '')).toBe(null);
    expect(await getPRNumberByHeadBranch('owner/repo', '   ')).toBe(null);
    expect(mockExecCommand).not.toHaveBeenCalled();
  });

  it('returns PR number when gh returns one PR', async () => {
    mockExecCommand.mockResolvedValue({ stdout: '[{"number": 42}]', stderr: '' });
    expect(await getPRNumberByHeadBranch('owner/repo', 'feat/foo')).toBe(42);
    const cmd = mockExecCommand.mock.calls[0][0];
    expect(cmd).toContain('gh pr list');
    expect(cmd).toContain('--head feat/foo');
    expect(cmd).toContain('--repo owner/repo');
  });

  it('returns null when no PRs', async () => {
    mockExecCommand.mockResolvedValue({ stdout: '[]', stderr: '' });
    expect(await getPRNumberByHeadBranch('owner/repo', 'main')).toBe(null);
  });

  it('returns null when gh throws', async () => {
    mockExecCommand.mockRejectedValue(new Error('gh not found'));
    expect(await getPRNumberByHeadBranch('owner/repo', 'branch')).toBe(null);
  });
});

describe('mergePullRequest', () => {
  beforeEach(() => {
    mockExecCommand.mockReset();
  });

  it('returns merged: true when gh pr merge succeeds', async () => {
    mockExecCommand.mockResolvedValue({ stdout: '', stderr: '' });
    const result = await mergePullRequest('owner/repo', 5, 'merge');
    expect(result).toEqual({ merged: true });
    expect(mockExecCommand.mock.calls[0][0]).toContain('gh pr merge 5');
    expect(mockExecCommand.mock.calls[0][0]).toContain('--repo owner/repo');
    expect(mockExecCommand.mock.calls[0][0]).toContain('--merge');
  });

  it('uses squash when method is squash', async () => {
    mockExecCommand.mockResolvedValue({ stdout: '', stderr: '' });
    await mergePullRequest('owner/repo', 3, 'squash');
    expect(mockExecCommand.mock.calls[0][0]).toContain('--squash');
  });

  it('returns merged: false with message when merge fails', async () => {
    mockExecCommand.mockRejectedValue(new Error('Merge conflict'));
    const result = await mergePullRequest('owner/repo', 1, 'merge');
    expect(result.merged).toBe(false);
    expect(result.message).toContain('Merge conflict');
  });
});
