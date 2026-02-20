/**
 * Unit tests for /implement command handler
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockPostComment: vi.fn().mockResolvedValue(undefined),
  mockMarkDone: vi.fn().mockResolvedValue(undefined),
  mockStartAgentWorkflowForIssue: vi.fn().mockResolvedValue('impl-workflow-123'),
  mockExecCommand: vi.fn(),
}));

vi.mock('../../../../container.js', () => ({
  container: {
    github: { postComment: mocks.mockPostComment },
    commandRunService: { markDone: mocks.mockMarkDone },
  },
}));

vi.mock('../../workflow.handler.js', () => ({
  startAgentWorkflowForIssue: (...args: unknown[]) => mocks.mockStartAgentWorkflowForIssue(...args),
}));

vi.mock('../../../../utils/shell.js', () => ({
  execCommand: (...args: unknown[]) => mocks.mockExecCommand(...args),
}));

vi.mock('../../../utils/activity-wrappers.js', () => ({
  getIssueDetailsForPrompt: vi.fn().mockResolvedValue({
    title: 'Issue title',
    body: 'Issue body',
    url: 'https://github.com/owner/repo/issues/42',
  }),
}));

import { handleImplementCommand } from '../implement.command.js';

describe('handleImplementCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 42,
    workspacePath: '/workspace',
    isPR: false,
    commandKey: 'owner/repo:issue:42:/implement',
    comment: { body: '/implement' },
    issue: { number: 42, title: 'Implement this', body: 'Body' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
    mocks.mockStartAgentWorkflowForIssue.mockResolvedValue('impl-workflow-123');
  });

  it('when not a PR, starts agent workflow for issue and posts comment', async () => {
    await handleImplementCommand(baseCtx);

    expect(mocks.mockStartAgentWorkflowForIssue).toHaveBeenCalledWith(
      'owner/repo',
      42,
      baseCtx.issue,
      expect.stringContaining('Implement the requested work'),
      '/implement',
      '/workspace'
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Implementation started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'implement',
          workflowId: 'impl-workflow-123',
          issueNumber: 42,
        }),
      })
    );
  });

  it('when PR with no linked issue, posts warning and marks done skipped', async () => {
    mocks.mockExecCommand.mockResolvedValueOnce({
      stdout: JSON.stringify({
        body: 'PR description',
        title: 'PR #7',
        number: 7,
        url: 'https://github.com/owner/repo/pull/7',
      }),
      stderr: '',
    });

    await handleImplementCommand({
      ...baseCtx,
      isPR: true,
      issueNum: 7,
      commandKey: 'owner/repo:pr:7:/implement',
    });

    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      7,
      expect.stringContaining('/implement needs a linked issue')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      'owner/repo:pr:7:/implement',
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'implement',
          skipped: true,
          reason: 'no_linked_issue',
          prNumber: 7,
        }),
      })
    );
  });

  it('when PR with linked issue, starts workflow for linked issue and posts comment', async () => {
    mocks.mockExecCommand
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          body: 'Fixes #10',
          title: 'PR #7',
          number: 7,
          url: 'https://github.com/owner/repo/pull/7',
        }),
        stderr: '',
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          title: 'Linked issue',
          body: 'Issue body',
          number: 10,
          url: 'https://github.com/owner/repo/issues/10',
        }),
        stderr: '',
      });

    await handleImplementCommand({
      ...baseCtx,
      isPR: true,
      issueNum: 7,
      commandKey: 'owner/repo:pr:7:/implement',
    });

    expect(mocks.mockStartAgentWorkflowForIssue).toHaveBeenCalledWith(
      'owner/repo',
      10,
      expect.objectContaining({ number: 10, title: 'Linked issue' }),
      expect.stringContaining('Implement the requested work'),
      '/implement',
      '/workspace'
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      7,
      expect.stringContaining('Implementation started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      'owner/repo:pr:7:/implement',
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'implement',
          workflowId: 'impl-workflow-123',
          linkedIssue: 10,
          prNumber: 7,
        }),
      })
    );
  });
});
