/**
 * Unit tests for /fix-validate command handler
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockPostComment: vi.fn().mockResolvedValue(undefined),
  mockGetRecentByTargetAndCommand: vi.fn().mockResolvedValue([]),
  mockMarkDone: vi.fn().mockResolvedValue(undefined),
}));

// Mock path must match what fix-validate.command.ts imports: from commands/ ../../../ = src
vi.mock('../../../../container.js', () => ({
  container: {
    github: { postComment: mocks.mockPostComment },
    commandRunService: {
      getRecentByTargetAndCommand: mocks.mockGetRecentByTargetAndCommand,
      markDone: mocks.mockMarkDone,
    },
  },
}));

vi.mock('../../workflow.handler.js', () => ({
  startAgentWorkflowForIssue: vi.fn().mockResolvedValue('workflow-123'),
}));

import { handleFixValidateCommand } from '../fix-validate.command.js';

describe('handleFixValidateCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 42,
    workspacePath: '/workspace',
    isPR: false,
    commandKey: 'owner/repo:issue:42:/fix-validate',
    issue: { number: 42, title: 'Test', body: 'Body' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockGetRecentByTargetAndCommand.mockResolvedValue([]);
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
  });

  it('should post "Run /validate-implementation first" when no prior validate result', async () => {
    mocks.mockGetRecentByTargetAndCommand.mockResolvedValue([]);

    await handleFixValidateCommand(baseCtx);

    expect(mocks.mockGetRecentByTargetAndCommand).toHaveBeenCalledWith('/workspace', {
      repo: 'owner/repo',
      targetType: 'issue',
      targetNumber: 42,
      command: '/validate-implementation',
      limit: 1,
    });
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Run /validate-implementation first')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'fix-validate',
          skipped: true,
          reason: 'no_prior_validate',
        }),
      })
    );
  });

  it('should start agent workflow when prior validate result exists', async () => {
    const { startAgentWorkflowForIssue } = await import('../../workflow.handler.js');
    mocks.mockGetRecentByTargetAndCommand.mockResolvedValue([
      {
        resultJson: {
          kind: 'validate-implementation',
          coverageReport: 'Missing X',
          gaps: [{ description: 'Add tests', severity: 'high' }],
          runAt: '2026-02-16T12:00:00Z',
        },
      },
    ]);

    await handleFixValidateCommand(baseCtx);

    expect(startAgentWorkflowForIssue).toHaveBeenCalledWith(
      'owner/repo',
      42,
      baseCtx.issue,
      expect.stringContaining('Gaps to fix'),
      '/fix-validate',
      '/workspace'
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Fix-validate started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'fix-validate',
          workflowId: 'workflow-123',
          gapCount: 1,
        }),
      })
    );
  });
});
