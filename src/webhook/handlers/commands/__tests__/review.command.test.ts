/**
 * Unit tests for /review command handler
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockPostComment: vi.fn().mockResolvedValue(undefined),
  mockMarkDone: vi.fn().mockResolvedValue(undefined),
  mockStartTemporalWorkflow: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../../container.js', () => ({
  container: {
    github: { postComment: mocks.mockPostComment },
    commandRunService: { markDone: mocks.mockMarkDone },
  },
}));

vi.mock('../../../../temporal/start-workflow.js', () => ({
  startTemporalWorkflow: (...args: unknown[]) => mocks.mockStartTemporalWorkflow(...args),
  workflowId: (_prefix: string, ...parts: (string | number)[]) => `pr-review-${parts.join('-')}`,
}));

vi.mock('../../../../temporal/workflows/pr-review.workflow.js', () => ({
  prReviewWorkflow: {},
}));

import { handleReviewCommand } from '../review.command.js';

describe('handleReviewCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 7,
    workspacePath: '/workspace',
    isPR: true,
    commandKey: 'owner/repo:pr:7:/review',
    issue: { number: 7, title: 'PR', body: '' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
    mocks.mockStartTemporalWorkflow.mockResolvedValue(undefined);
  });

  it('when not a PR, posts warning and marks done skipped', async () => {
    await handleReviewCommand({ ...baseCtx, isPR: false });

    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      7,
      expect.stringContaining('for Pull Requests only')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'review',
          skipped: true,
          reason: 'not_a_pr',
        }),
      })
    );
    expect(mocks.mockStartTemporalWorkflow).not.toHaveBeenCalled();
  });

  it('when PR, starts pr-review workflow and posts comment', async () => {
    await handleReviewCommand(baseCtx);

    expect(mocks.mockStartTemporalWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        workflowId: expect.any(String),
        args: [
          expect.objectContaining({
            repo: 'owner/repo',
            prNumber: 7,
            workspacePath: '/workspace',
            commandKey: baseCtx.commandKey,
          }),
        ],
      })
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      7,
      expect.stringContaining('PR review workflow started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'review',
          workflowId: expect.any(String),
        }),
      })
    );
  });
});
