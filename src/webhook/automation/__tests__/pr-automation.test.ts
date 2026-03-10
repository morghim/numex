/**
 * Tests for PR automation: maybeStartAutoPRReview (ready_for_review, reopened), maybeStartAutoMergeOnApproval.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  maybeStartAutoPRReview,
  maybeStartAutoMergeOnApproval,
  getReviewCooldownKey,
} from '../pr-automation.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';

vi.mock('../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

vi.mock('../../../temporal/start-workflow.js', () => ({
  startTemporalWorkflowIfNotRunning: vi.fn(),
  workflowIdDeterministic: vi.fn((_prefix: string, _repo: string, pr: number) => `pr-review-${pr}`),
}));

const mockMergePullRequest = vi.fn();
const mockPostComment = vi.fn();
vi.mock('../../../container.js', () => ({
  container: {
    github: {
      mergePullRequest: (...args: unknown[]) => mockMergePullRequest(...args),
      postComment: (...args: unknown[]) => mockPostComment(...args),
    },
  },
}));

describe('getReviewCooldownKey', () => {
  it('returns key with repo slash replaced', () => {
    expect(getReviewCooldownKey('owner/repo', 5)).toBe('pr-review-owner-repo-5');
  });
});

describe('maybeStartAutoPRReview', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.clearAllMocks();
  });

  it('returns early when workspacePath is undefined', async () => {
    await maybeStartAutoPRReview('owner/repo', 1, 'opened', undefined);
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does not start when action is ready_for_review but config is false', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoReviewOnReadyForReview: false,
      autoReviewOnPR: false,
      autoReReviewOnPush: false,
      reviewCooldownMs: 300_000,
    } as any);
    const { startTemporalWorkflowIfNotRunning } = await import('../../../temporal/start-workflow.js');
    await maybeStartAutoPRReview('owner/repo', 1, 'ready_for_review', '/ws');
    expect(startTemporalWorkflowIfNotRunning).not.toHaveBeenCalled();
  });

  it('starts review when action is ready_for_review and autoReviewOnReadyForReview is true', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoReviewOnReadyForReview: true,
      autoReviewOnPR: false,
      autoReReviewOnPush: false,
      reviewCooldownMs: 300_000,
      preReviewTools: [],
    } as any);
    const { startTemporalWorkflowIfNotRunning } = await import('../../../temporal/start-workflow.js');
    vi.mocked(startTemporalWorkflowIfNotRunning).mockResolvedValue('started');
    await maybeStartAutoPRReview('owner/repo', 2, 'ready_for_review', '/ws');
    expect(getWorkspaceAutomationConfig).toHaveBeenCalledWith('/ws');
    expect(startTemporalWorkflowIfNotRunning).toHaveBeenCalled();
  });

  it('starts review when action is reopened and autoReviewOnPR is true', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoReviewOnReadyForReview: false,
      autoReviewOnPR: true,
      autoReReviewOnPush: false,
      reviewCooldownMs: 300_000,
      preReviewTools: [],
    } as any);
    const { startTemporalWorkflowIfNotRunning } = await import('../../../temporal/start-workflow.js');
    vi.mocked(startTemporalWorkflowIfNotRunning).mockResolvedValue('started');
    await maybeStartAutoPRReview('owner/repo', 3, 'reopened', '/ws');
    expect(startTemporalWorkflowIfNotRunning).toHaveBeenCalled();
  });
});

describe('maybeStartAutoMergeOnApproval', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    mockMergePullRequest.mockReset();
    mockPostComment.mockReset();
  });

  it('returns early when workspacePath is undefined', async () => {
    await maybeStartAutoMergeOnApproval('owner/repo', 1, { state: 'approved' }, undefined);
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
    expect(mockMergePullRequest).not.toHaveBeenCalled();
  });

  it('returns early when review state is not approved', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoMergeOnApproval: true } as any);
    await maybeStartAutoMergeOnApproval('owner/repo', 1, { state: 'changes_requested' }, '/ws');
    expect(mockMergePullRequest).not.toHaveBeenCalled();
  });

  it('returns early when autoMergeOnApproval is false', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoMergeOnApproval: false } as any);
    await maybeStartAutoMergeOnApproval('owner/repo', 1, { state: 'approved' }, '/ws');
    expect(mockMergePullRequest).not.toHaveBeenCalled();
  });

  it('merges and posts success comment when merge succeeds', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoMergeOnApproval: true } as any);
    mockMergePullRequest.mockResolvedValue({ merged: true });
    mockPostComment.mockResolvedValue(undefined);

    await maybeStartAutoMergeOnApproval('owner/repo', 4, { state: 'approved' }, '/ws');

    expect(mockMergePullRequest).toHaveBeenCalledWith('owner/repo', 4, 'merge');
    expect(mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      4,
      expect.stringContaining('Auto-merge:** PR #4 was merged')
    );
  });

  it('posts skip comment when merge returns merged: false', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoMergeOnApproval: true } as any);
    mockMergePullRequest.mockResolvedValue({ merged: false, message: 'Merge conflict' });
    mockPostComment.mockResolvedValue(undefined);

    await maybeStartAutoMergeOnApproval('owner/repo', 5, { state: 'approved' }, '/ws');

    expect(mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      5,
      expect.stringContaining('Auto-merge skipped')
    );
  });

  it('posts error comment when merge throws', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoMergeOnApproval: true } as any);
    mockMergePullRequest.mockRejectedValue(new Error('Network error'));
    mockPostComment.mockResolvedValue(undefined);

    await maybeStartAutoMergeOnApproval('owner/repo', 6, { state: 'approved' }, '/ws');

    expect(mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      6,
      expect.stringContaining('Auto-merge failed')
    );
  });
});
