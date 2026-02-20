/**
 * Unit tests for /fix command handler
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockPostComment: vi.fn().mockResolvedValue(undefined),
  mockMarkDone: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../../container.js', () => ({
  container: {
    github: { postComment: mocks.mockPostComment },
    commandRunService: { markDone: mocks.mockMarkDone },
  },
}));

vi.mock('../../workflow.handler.js', () => ({
  startAgentWorkflowForIssue: vi.fn().mockResolvedValue('fix-workflow-123'),
}));

// getPRAndLinkedIssue uses execCommand (gh). Mock shell so it returns controlled PR/issue JSON.
const mockExecCommand = vi.fn();
vi.mock('../../../../utils/shell.js', () => ({
  execCommand: (...args: unknown[]) => mockExecCommand(...args),
}));

import { handleFixCommand } from '../fix.command.js';

describe('handleFixCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 42,
    workspacePath: '/workspace',
    isPR: false,
    commandKey: 'owner/repo:issue:42:/fix',
    issue: { number: 42, title: 'Fix bug', body: 'Body' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
  });

  it('when not a PR, starts agent workflow and posts comment', async () => {
    await handleFixCommand(baseCtx);

    const { startAgentWorkflowForIssue } = await import('../../workflow.handler.js');
    expect(startAgentWorkflowForIssue).toHaveBeenCalledWith(
      'owner/repo',
      42,
      baseCtx.issue,
      undefined,
      '/fix',
      '/workspace'
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Fix started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({ kind: 'fix', workflowId: 'fix-workflow-123' }),
      })
    );
  });

  it('when PR with no linked issue, posts warning and marks done skipped', async () => {
    // getPRAndLinkedIssue calls gh pr view; body has no "Fixes #" so no linked issue
    mockExecCommand.mockResolvedValueOnce({
      stdout: JSON.stringify({ body: 'PR description', title: 'PR #42', number: 42, url: 'https://github.com/owner/repo/pull/42' }),
      stderr: '',
    });

    await handleFixCommand({ ...baseCtx, isPR: true });

    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining("couldn't find a linked issue")
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'fix',
          skipped: true,
          reason: 'no_linked_issue',
        }),
      })
    );
  });

  it('when PR with linked issue, starts workflow for linked issue and posts comment', async () => {
    // First call: gh pr view (body with "Fixes #10"); second: gh issue view 10
    mockExecCommand
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          body: 'Fixes #10',
          title: 'PR #42',
          number: 42,
          url: 'https://github.com/owner/repo/pull/42',
        }),
        stderr: '',
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          title: 'Linked',
          body: '',
          number: 10,
          url: 'https://github.com/owner/repo/issues/10',
        }),
        stderr: '',
      });

    await handleFixCommand({ ...baseCtx, isPR: true });

    const { startAgentWorkflowForIssue } = await import('../../workflow.handler.js');
    expect(startAgentWorkflowForIssue).toHaveBeenCalledWith(
      'owner/repo',
      10,
      expect.objectContaining({ number: 10, title: 'Linked', body: '' }),
      undefined,
      '/fix',
      '/workspace'
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Fix started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'fix',
          workflowId: 'fix-workflow-123',
          linkedIssue: 10,
        }),
      })
    );
  });
});
