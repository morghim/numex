/**
 * Unit Tests for Mention Command Handler (Dispatcher)
 *
 * Tests command parsing, dispatching, deduplication, and error handling.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockUpdateResult = vi.fn();
const mockGetProjectByWorkspace = vi.fn();
const mockGetTasksByProject = vi.fn();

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
    projectService: {
      getProjectByWorkspace: (path: string) => mockGetProjectByWorkspace(path),
    },
    taskService: {
      getTasksByProject: (path: string) => mockGetTasksByProject(path),
    },
  },
}));

vi.mock('../../../services/plan-validation.service.js', () => ({
  planValidationService: {
    updateResult: (...args: unknown[]) => mockUpdateResult(...args),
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
  stripMentionAndCommand: vi.fn(),
  isBotUser: vi.fn().mockReturnValue(false),
  formatAlreadyProcessed: vi.fn().mockReturnValue('already processed'),
  formatProcessing: vi.fn().mockReturnValue('processing'),
  formatStatus: vi.fn().mockReturnValue('status report'),
  formatHelp: vi.fn().mockReturnValue('help text'),
  commandRunComment: vi.fn((s: string) => s),
  COMMAND_RUN_MARKER: '<!-- numrh-saas:command-run -->',
}));

vi.mock('../../../services/command-run.service.js', () => ({
  CommandRunService: vi.fn(),
  commandRunService: { _type: 'CommandRunService' },
  buildCommandKey: vi.fn(
    (repo: string, type: string, num: number, cmd: string) => `${repo}:${type}:${num}:${cmd}`
  ),
  getCommandKeyCommand: vi.fn((cmd: string) => (cmd === '/proceed-to-plan' ? '/plan' : cmd)),
}));

// Mock command handler registry (factory)
const mockHandler = vi.fn().mockResolvedValue(undefined);
vi.mock('../commands/registry.js', () => ({
  commandHandlerRegistry: {
    getHandler: vi.fn(() => mockHandler),
  },
}));

// Mock all command handlers (for tests that assert on handler calls via registry)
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
import { parseMentionCommand, stripMentionAndCommand, isBotUser } from '../../utils/webhook.helpers.js';
import { container } from '../../../container.js';
import { commandHandlerRegistry } from '../commands/registry.js';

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

  const mockProject = {
    project: { id: 'proj-1', githubProjectNumber: null, githubProjectOwner: 'owner' },
  };
  const mockTask = { id: 'task-1', githubIssueNumber: 42, title: 'Issue #42' };

  beforeEach(() => {
    vi.clearAllMocks();
    mockHandler.mockResolvedValue(undefined);
    (commandHandlerRegistry.getHandler as ReturnType<typeof vi.fn>).mockReturnValue(mockHandler);
    (parseMentionCommand as any).mockReturnValue({ command: '/plan', force: false });
    (stripMentionAndCommand as any).mockReturnValue('');
    (isBotUser as any).mockReturnValue(false);
    mockCommandRunService.getByKey.mockResolvedValue(null);
    mockCommandRunService.getRecentByTarget.mockResolvedValue([]);
    mockCommandRunService.getRecentByTargetAndCommand.mockResolvedValue([]);
    mockCommandRunService.start.mockResolvedValue({ command: '/plan', status: 'running' });
    mockCommandRunService.markDone.mockResolvedValue(undefined);
    mockCommandRunService.markFailed.mockResolvedValue(undefined);
    mockGithubService.postComment.mockResolvedValue(undefined);
    mockGetProjectByWorkspace.mockResolvedValue(mockProject);
    mockGetTasksByProject.mockResolvedValue([mockTask]);
    mockUpdateResult.mockResolvedValue({ id: 'v1', validationResult: 'approved' });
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
    expect(commandHandlerRegistry.getHandler).toHaveBeenCalledWith('/plan');
    expect(mockHandler).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: 'owner/repo',
        issueNum: 42,
        workspacePath: '/test/workspace',
        isPR: false,
      })
    );
  });

  it('should dispatch /proceed-to-plan to handlePlanCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/proceed-to-plan', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/proceed-to-plan', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockHandler).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: 'owner/repo',
        issueNum: 42,
        workspacePath: '/test/workspace',
        isPR: false,
      })
    );
  });

  it('should return Already processed for /proceed-to-plan when /plan already ran (same command-run key)', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/proceed-to-plan', force: false });
    const planningKey = 'owner/repo:issue:42:/plan';
    mockCommandRunService.getByKey.mockImplementation((_wp: string, key: string) =>
      Promise.resolve(key === planningKey ? { command: '/plan', status: 'done' } : null)
    );
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockGithubService.postComment).toHaveBeenCalledWith('owner/repo', 42, 'already processed');
    expect(mockHandler).not.toHaveBeenCalled();
    expect(mockCommandRunService.start).not.toHaveBeenCalled();
  });

  it('should dispatch /review to handleReviewCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/review', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/review', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockHandler).toHaveBeenCalled();
  });

  it('should dispatch /fix to handleFixCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/fix', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/fix', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockHandler).toHaveBeenCalled();
  });

  it('should dispatch /implement to handleImplementCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/implement', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/implement', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockHandler).toHaveBeenCalled();
  });

  it('should dispatch /validate-implementation to handleValidateImplementationCommand', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/validate-implementation', force: false });
    mockCommandRunService.start.mockResolvedValue({ command: '/validate-implementation', status: 'running' });
    await handleMentionCommandFromIssueComment(basePayload);
    expect(mockHandler).toHaveBeenCalledWith(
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
    expect(mockHandler).toHaveBeenCalledWith(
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
    expect(mockHandler).toHaveBeenCalledWith(
      expect.objectContaining({ isPR: true })
    );
  });

  it('should use config.workspacePath when no workspacePath provided', async () => {
    await handleMentionCommandFromIssueComment({ ...basePayload, workspacePath: undefined as any });
    expect(mockHandler).toHaveBeenCalledWith(
      expect.objectContaining({ workspacePath: '/default/workspace' })
    );
  });

  it('should skip duplicate commands', async () => {
    mockCommandRunService.getByKey.mockResolvedValue({
      command: '/plan', status: 'done', resultUrl: 'https://example.com',
    });

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockGithubService.postComment).toHaveBeenCalledWith('owner/repo', 42, 'already processed');
    expect(mockHandler).not.toHaveBeenCalled();
  });

  it('should handle /status command', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/status', force: false });
    mockCommandRunService.getRecentByTarget.mockResolvedValue([]);

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockGithubService.postComment).toHaveBeenCalledWith('owner/repo', 42, 'status report');
    expect(mockCommandRunService.start).not.toHaveBeenCalled();
  });

  it('should handle command errors gracefully', async () => {
    mockHandler.mockRejectedValue(new Error('workflow failed'));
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

  it('should update stored validation result and post comment for /approve-plan (human validation path)', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/approve-plan', force: false });
    (stripMentionAndCommand as any).mockReturnValue('looks good');

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockGetProjectByWorkspace).toHaveBeenCalledWith('/test/workspace');
    expect(mockGetTasksByProject).toHaveBeenCalledWith('/test/workspace');
    expect(mockUpdateResult).toHaveBeenCalledWith(
      '/test/workspace',
      'proj-1',
      'task-1',
      'approved',
      'looks good'
    );
    expect(mockGithubService.postComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Plan validation')
    );
    expect(mockGithubService.postComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('approved')
    );
    expect(mockHandler).not.toHaveBeenCalled();
  });

  it('should update stored validation result and post comment for /reject-plan (human validation path)', async () => {
    (parseMentionCommand as any).mockReturnValue({ command: '/reject-plan', force: false });
    (stripMentionAndCommand as any).mockReturnValue('missing rollback step');
    mockUpdateResult.mockResolvedValue({ id: 'v1', validationResult: 'rejected' });

    await handleMentionCommandFromIssueComment(basePayload);

    expect(mockUpdateResult).toHaveBeenCalledWith(
      '/test/workspace',
      'proj-1',
      'task-1',
      'rejected',
      'missing rollback step'
    );
    expect(mockGithubService.postComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('rejected')
    );
    expect(mockHandler).not.toHaveBeenCalled();
  });
});
