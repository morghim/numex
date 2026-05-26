/**
 * Unit Tests for Issue Comment Handler (Discussion / Q&A — Issue #90)
 *
 * Tests handleIssueComment: mention-command vs non-command (Q&A path), bot/own comment skip,
 * and that when ENABLE_DISCUSSION_QA would allow routing, the handler runs Q&A flow.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockGetSessionInfo = vi.fn();
const mockCreateTempSnapshot = vi.fn();
const mockPostComment = vi.fn();
const mockSpawnAgentAndCollectResponse = vi.fn();
const mockGetAgentByType = vi.fn();

vi.mock('../../../container.js', () => ({
  container: {
    sessionManager: {
      getSessionInfo: (repo: string, issueNum: number) => mockGetSessionInfo(repo, issueNum),
      saveSession: vi.fn(),
    },
    workspaceSnapshot: {
      createTempSnapshot: (repo: string, issueNum: number) => mockCreateTempSnapshot(repo, issueNum),
    },
    github: {
      postComment: (repo: string, issueNum: number, body: string) => mockPostComment(repo, issueNum, body),
      createDraftPullRequest: vi.fn(),
      postErrorComment: vi.fn(),
      shouldCreatePR: vi.fn().mockReturnValue(false),
    },
    agentProcess: {
      spawnAgentAndCollectResponse: (...args: unknown[]) => mockSpawnAgentAndCollectResponse(...args),
    },
    agentService: {
      getAgentByType: (path: string, type: string) => mockGetAgentByType(path, type),
    },
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: {
    discussionAgentType: undefined as string | undefined,
  },
}));

vi.mock('../../utils/webhook.helpers.js', () => ({
  parseMentionCommand: vi.fn(),
  COMMAND_RUN_MARKER: '<!-- numrh-saas:command-run -->',
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { handleIssueComment } from '../issue-comment.handler.js';
import { parseMentionCommand } from '../../utils/webhook.helpers.js';

describe('handleIssueComment (Issue #90 — discussion Q&A)', () => {
  const repo = 'owner/repo';
  const issueNum = 42;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSessionInfo.mockResolvedValue(null);
    mockCreateTempSnapshot.mockResolvedValue('/tmp/snapshot-123');
    mockSpawnAgentAndCollectResponse.mockResolvedValue('Agent reply here.');
    (parseMentionCommand as ReturnType<typeof vi.fn>).mockReturnValue(null);
  });

  it('skips processing when comment is a mention-command (dispatched elsewhere)', async () => {
    (parseMentionCommand as ReturnType<typeof vi.fn>).mockReturnValue({ command: '/plan', force: false });
    const comment = {
      body: '@numrh-saas /plan',
      user: { login: 'user1', type: 'User' },
    };

    await handleIssueComment(repo, issueNum, comment as any);

    expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    expect(mockPostComment).not.toHaveBeenCalled();
  });

  it('runs Q&A path when comment is not a mention-command and posts agent response', async () => {
    const comment = {
      body: 'What is the expected behavior for the login endpoint?',
      user: { login: 'user1', type: 'User' },
    };

    await handleIssueComment(repo, issueNum, comment as any);

    expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalledWith(
      comment.body,
      expect.any(String),
      expect.objectContaining({ mode: 'ask', timeout: 5 * 60 * 1000 })
    );
    expect(mockPostComment).toHaveBeenCalledWith(
      repo,
      issueNum,
      expect.stringContaining('🤖 **Agent Update:**')
    );
    expect(mockPostComment).toHaveBeenCalledWith(
      repo,
      issueNum,
      expect.stringContaining('Agent reply here.')
    );
  });

  it('skips when comment body contains command-run marker (our own comment)', async () => {
    (parseMentionCommand as ReturnType<typeof vi.fn>).mockReturnValue(null);
    const comment = {
      body: 'Some text <!-- numrh-saas:command-run -->',
      user: { login: 'user1', type: 'User' },
    };

    await handleIssueComment(repo, issueNum, comment as any);

    expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    expect(mockPostComment).not.toHaveBeenCalled();
  });

  it('skips when comment is from a bot user', async () => {
    const comment = {
      body: 'A bot question',
      user: { login: 'github-actions[bot]', type: 'Bot' },
    };

    await handleIssueComment(repo, issueNum, comment as any);

    expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    expect(mockPostComment).not.toHaveBeenCalled();
  });

  it('returns early when comment object is missing', async () => {
    await handleIssueComment(repo, issueNum, null as any);

    expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    expect(mockPostComment).not.toHaveBeenCalled();
  });

  it('creates temp snapshot when no session exists and runs Q&A', async () => {
    mockGetSessionInfo.mockResolvedValue(null);
    const comment = {
      body: 'Can we add retry logic?',
      user: { login: 'user1', type: 'User' },
    };

    await handleIssueComment(repo, issueNum, comment as any);

    expect(mockCreateTempSnapshot).toHaveBeenCalledWith(repo, issueNum);
    expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalled();
    expect(mockPostComment).toHaveBeenCalled();
  });

  it('uses provided workspace path when given', async () => {
    const comment = {
      body: 'Question about the API',
      user: { login: 'user1', type: 'User' },
    };

    await handleIssueComment(repo, issueNum, comment as any, '/given/workspace');

    expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalledWith(
      expect.any(String),
      '/given/workspace',
      expect.any(Object)
    );
  });
});
