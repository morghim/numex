/**
 * Unit Tests for Mention Command Handler (Dispatcher)
 *
 * Tests command parsing, dispatching, deduplication, and error handling.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// vi.mock factories are hoisted — cannot reference external variables
vi.mock('../../../container.js', () => ({
  container: {
    github: {
      postComment: vi.fn(),
    },
    commandRunService: {
      start: vi.fn().mockResolvedValue({ command: '/plan', status: 'running' }),
      getByKey: vi.fn().mockResolvedValue(null),
      getRecentByTarget: vi.fn().mockResolvedValue([]),
      getRecentByTargetAndCommand: vi.fn().mockResolvedValue([]),
      markDone: vi.fn(),
      markFailed: vi.fn(),
    },
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: {
    workspacePath: '/default/workspace',
    botUsername: 'numrh-saas',
  },
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('../../utils/webhook.helpers.js', () => ({
  parseMentionCommand: vi.fn(),
  isBotUser: vi.fn().mockReturnValue(false),
  formatAlreadyProcessed: vi.fn().mockReturnValue('already processed'),
  formatProcessing: vi.fn().mockReturnValue('processing'),
  formatStatus: vi.fn().mockReturnValue('status report'),
}));

vi.mock('../../../services/command-run.service.js', () => ({
  CommandRunService: vi.fn(),
  commandRunService: { _type: 'CommandRunService' },
  buildCommandKey: vi.fn(
    (repo: string, type: string, num: number, cmd: string) => `${repo}:${type}:${num}:${cmd}`
  ),
}));

// Mock all command handlers
vi.mock('../commands/index.js', () => ({
  handlePlanCommand: vi.fn(),
  handleContinueCommand: vi.fn(),
  handleImplementCommand: vi.fn(),
  handleReviewCommand: vi.fn(),
  handleDiffSummaryCommand: vi.fn(),
  handleCheckTestsCommand: vi.fn(),
  handleRefactorCommand: vi.fn(),
  handleLintCommand: vi.fn(),
  handleBuildAndFixCommand: vi.fn(),
  handleSecurityCommand: vi.fn(),
  handleAgentNLCommand: vi.fn(),
  handleFixCommand: vi.fn(),
  handleFixPRCommand: vi.fn(),
  handleValidateImplementationCommand: vi.fn(),
  handleFixValidateCommand: vi.fn(),
  handleCommitPushCommand: vi.fn(),
}));

import { handleMentionCommandFromIssueComment } from '../mention-command.handler.js';
import { parseMentionCommand, isBotUser } from '../../utils/webhook.helpers.js';
import { container } from '../../../container.js';
import {
  handlePlanCommand,
  handleReviewCommand,
  handleFixCommand,
  handleImplementCommand,
  handleValidateImplementationCommand,
  handleFixValidateCommand,
} from '../commands/index.js';

// Access mocked services via the mocked container
const mockGithubService = container.github as any;
const mockCommandRunService = container.commandRunService as any;

describe('handleMentionCommandFromIssueComment', () => {
  const basePayload = {
    repo: 'owner/repo',
    issue: { number: 42, pull_request: undefined } as any,
    comment: { id: 100, body: '@numrh-saas /plan', html_url: 'https://example.com' } as any,
    workspacePath: '/test/workspace',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Re-set mock return values after clearAllMocks
    (parseMentionCommand as any).mockReturnValue({ command: '/plan', force: false });
    (isBotUser as any).mockReturnValue(false);
    mockCommandRunService.getByKey.mockResolvedValue(null);
    mockCommandRunService.getRecentByTarget.mockResolvedValue([]);
    mockCommandRunService.getRecentByTargetAndCommand.mockResolvedValue([]);
    mockCommandRunService.start.mockResolvedValue({ command: '/plan', status: 'running' });
    mockCommandRunService.markDone.mockResolvedValue(undefined);
    mockCommandRunService.markFailed.mockResolvedValue(undefined);
    mockGithubService.postComment.mockResolvedValue(undefined);
  });

  it('should return early if comment is null', async () => {
    await handleMentionCommandFromIssueComment({ ...basePayload, comment: null as any });
    expect(mockGithubService.postComment).not.toHaveBeenCalled();
  });

  it('should return early if comment is from bot', async () => {
    (isBotUser as any).mockReturnValue(true);
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockGithubService.postComment).not.toHaveBeenCalled();
  });

  it('should return early if no command is parsed', async () => {
    (parseMentionCommand as any).mockReturnValue(null);
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockGithubService.postComment).not.toHaveBeenCalled();
  });

  it('should return early if comment contains command-run marker', async () => {
    const payload = {
      ...basePayload,
      comment: { ...basePayload.comment, body: 'some text <!-- numrh-saas:command-run -->' },
    };
    await handleMentionCommandFromIssueComment(payload);
    expect(mockCommandRunService.start).not.toHaveBeenCalled();
  });

  it('should dispatch /plan to handlePlanCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/plan', force: false });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handlePlanCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: 'owner/repo',
        issueNum: 42,
        workspacePath: '/test/workspace',
        isPR: false,
      })
    );
  });

  it('should dispatch /review to handleReviewCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/review', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/review', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handleReviewCommand).toHaveBeenCalled();
  });

  it('should dispatch /fix to handleFixCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/fix', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/fix', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handleFixCommand).toHaveBeenCalled();
  });

  it('should dispatch /implement to handleImplementCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/implement', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/implement', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handleImplementCommand).toHaveBeenCalled();
  });

  it('should dispatch /validate-implementation to handleValidateImplementationCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/validate-implementation', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/validate-implementation', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handleValidateImplementationCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: 'owner/repo',
        issueNum: 42,
        workspacePath: '/test/workspace',
        isPR: false,
      })
    );
  });

  it('should dispatch /fix-validate to handleFixValidateCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/fix-validate', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/fix-validate', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(handleFixValidateCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: 'owner/repo',
        issueNum: 42,
        workspacePath: '/test/workspace',
        isPR: false,
      })
    );
  });

  it('should set isPR=true when issue has pull_request field', async () => {
    const prPayload = {
      ...basePayload,
      issue: { number: 42, pull_request: { url: 'https://api.github.com/pr/42' } },
    };
    await handleMentionCommandFromIssueComment(prPayload);
    expect(handlePlanCommand).toHaveBeenCalledWith(
      expect.objectContaining({ isPR: true })
    );
  });

  it('should use config.workspacePath when no workspacePath provided', async () => {
    await handleMentionCommandFromIssueComment({ ...basePayload, workspacePath: undefined as any });
    expect(handlePlanCommand).toHaveBeenCalledWith(
      expect.objectContaining({ workspacePath: '/default/workspace' })
    );
  });

  it('should skip duplicate commands', async () => {
    mockCommandRunService.getByKey.mockResolvedValue({
      command: '/plan', status: 'done', resultUrl: 'https://example.com',
    });

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockGithubService.postComment).toHaveBeenCalledWith('owner/repo', 42, 'already processed');
    expect(handlePlanCommand).not.toHaveBeenCalled();
  });

  it('should handle /status command', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/status', force: false });
    mockCommandRunService.getRecentByTarget.mockResolvedValue([]);

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockGithubService.postComment).toHaveBeenCalledWith('owner/repo', 42, 'status report');
    expect(mockCommandRunService.start).not.toHaveBeenCalled();
  });

  it('should handle command errors gracefully', async () => {
    (handlePlanCommand as any).mockRejectedValue(new Error('workflow failed'));
    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockCommandRunService.markFailed).toHaveBeenCalledWith(
      '/test/workspace',
      expect.any(String),
      { message: 'workflow failed' }
    );
    expect(mockGithubService.postComment).toHaveBeenCalledWith(
      'owner/repo', 42,
      expect.stringContaining('Command failed')
    );
  });
});
