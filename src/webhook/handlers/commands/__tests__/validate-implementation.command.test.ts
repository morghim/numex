/**
 * Unit tests for /validate-implementation command handler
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
  workflowId: (prefix: string, issueNum: number) => `${prefix}-${issueNum}-id`,
}));

vi.mock('../../../../temporal/workflows/validate-implementation.workflow.js', () => ({
  validateImplementationWorkflow: {},
}));

import { handleValidateImplementationCommand } from '../validate-implementation.command.js';

describe('handleValidateImplementationCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 42,
    workspacePath: '/workspace',
    isPR: false,
    commandKey: 'owner/repo:issue:42:/validate-implementation',
    issue: { number: 42, title: 'Issue', body: '' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
    mocks.mockStartTemporalWorkflow.mockResolvedValue(undefined);
  });

  it('starts validate-implementation workflow and posts comment', async () => {
    await handleValidateImplementationCommand(baseCtx);

    expect(mocks.mockStartTemporalWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        workflowId: expect.stringMatching(/validate-impl-42-/),
        args: [
          expect.objectContaining({
            repo: 'owner/repo',
            issueNumber: 42,
            isPR: false,
            workspacePath: '/workspace',
            commandKey: baseCtx.commandKey,
          }),
        ],
      })
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Validate implementation started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'validate-implementation',
          workflowId: expect.any(String),
        }),
      })
    );
  });
});
