/**
 * Unit Tests for Discuss Service
 * Tests expert discussion flow, agent debate loop, and voting tally.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Mocks ───────────────────────────────────────────────────────────────────

const mockSpawnAgent = vi.fn();
const mockGetProjectByWorkspace = vi.fn();

vi.mock('../../container.js', () => ({
  container: {
    agentProcess: { spawnAgentAndCollectResponse: (...args: unknown[]) => mockSpawnAgent(...args) },
    projectService: { getProjectByWorkspace: (...args: unknown[]) => mockGetProjectByWorkspace(...args) },
  },
}));

vi.mock('../../config/index.js', () => ({
  config: {
    model: 'auto',
    discuss: {
      modelPool: ['model-a', 'model-b', 'model-c'],
      maxModels: 2,
      maxReplies: 2,
      githubCategory: 'General',
    },
  },
}));

vi.mock('../codebase-analysis.service.js', () => ({
  analyzeCodebase: vi.fn().mockResolvedValue({
    framework: 'express',
    primaryLanguage: 'typescript',
    packageManager: 'npm',
    dependencies: { backend: ['express', 'typescript'], frontend: [] },
    structure: ['src/', 'tests/'],
    filePatterns: { backend: [], frontend: [], tests: [], config: [] },
  }),
}));

vi.mock('../../utils/prompt-context-builder.js', () => ({
  buildPromptContext: vi.fn().mockResolvedValue({ contextBlock: '', rulesIncluded: 0, skillsIncluded: 0, knowledgeIncluded: 0, contextTokens: 0 }),
}));

const mockCreateDiscussion = vi.fn();
const mockListComments = vi.fn();
const mockPostComment = vi.fn();
const mockReplyComment = vi.fn();

vi.mock('../github/discussions.js', () => ({
  createDiscussion: (...args: unknown[]) => mockCreateDiscussion(...args),
  listDiscussionComments: (...args: unknown[]) => mockListComments(...args),
  postDiscussionComment: (...args: unknown[]) => mockPostComment(...args),
  replyToDiscussionComment: (...args: unknown[]) => mockReplyComment(...args),
}));

vi.mock('../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { analyzeCodebase } from '../codebase-analysis.service.js';
import { buildPromptContext } from '../../utils/prompt-context-builder.js';
import { runExpertDiscussion, runAgentDebate } from '../discuss.service.js';

describe('Discuss Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProjectByWorkspace.mockResolvedValue(null);
    mockCreateDiscussion.mockResolvedValue({ number: 1, nodeId: 'D_1', url: 'https://github.com/o/r/discussions/1' });
    mockListComments.mockResolvedValue([]);
    mockPostComment.mockResolvedValue({ nodeId: 'C_1' });
    mockReplyComment.mockResolvedValue({ nodeId: 'R_1' });
  });

  describe('runExpertDiscussion', () => {
    it('should return agent summary and discussion URL', async () => {
      mockSpawnAgent.mockResolvedValue('Here is my expert analysis of the feature.');

      const result = await runExpertDiscussion({
        topic: 'How should we implement caching?',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
      });

      expect(result.summary).toContain('expert analysis');
      expect(result.discussionUrl).toContain('discussions/1');
      expect(result.followUpQuestions).toBeUndefined();
      expect(mockCreateDiscussion).toHaveBeenCalledTimes(1);
    });

    it('should detect follow-up questions and not create discussion yet', async () => {
      mockSpawnAgent.mockResolvedValue(
        'I need more information:\nWhat is your target latency?\nWhich cache backend do you prefer?\nDo you need cache invalidation?',
      );

      const result = await runExpertDiscussion({
        topic: 'Add caching',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
      });

      expect(result.followUpQuestions).toBeDefined();
      expect(result.followUpQuestions!.length).toBeGreaterThanOrEqual(2);
      expect(mockCreateDiscussion).not.toHaveBeenCalled();
    });

    it('should return single trimmed text as follow-up when marker present but no question lines', async () => {
      mockSpawnAgent.mockResolvedValue('Could you clarify the scope of the feature? We need more details.');

      const result = await runExpertDiscussion({
        topic: 'Scope',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
      });

      expect(result.followUpQuestions).toBeDefined();
      expect(result.followUpQuestions!.length).toBe(1);
      expect(result.followUpQuestions![0]).toContain('clarify');
      expect(mockCreateDiscussion).not.toHaveBeenCalled();
    });

    it('should skip posting when skipPost is true', async () => {
      mockSpawnAgent.mockResolvedValue('Analysis complete.');

      const result = await runExpertDiscussion({
        topic: 'Test topic',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
        skipPost: true,
      });

      expect(result.summary).toBe('Analysis complete.');
      expect(result.discussionUrl).toBeUndefined();
      expect(mockCreateDiscussion).not.toHaveBeenCalled();
    });

    it('should throw on empty agent response', async () => {
      mockSpawnAgent.mockResolvedValue('');

      await expect(
        runExpertDiscussion({ topic: 'Test', workspacePath: '/tmp/p', repo: 'o/r' }),
      ).rejects.toThrow(/empty response/i);
    });

    it('should return summary without discussionUrl when createDiscussion throws', async () => {
      mockSpawnAgent.mockResolvedValue('Here is my answer.');
      mockCreateDiscussion.mockRejectedValueOnce(new Error('GitHub API error'));

      const result = await runExpertDiscussion({
        topic: 'Test',
        workspacePath: '/tmp/p',
        repo: 'owner/repo',
      });

      expect(result.summary).toContain('my answer');
      expect(result.discussionUrl).toBeUndefined();
    });

    it('should include learned context when project exists for workspace', async () => {
      mockGetProjectByWorkspace.mockResolvedValueOnce({
        project: { id: 'proj-1', workspacePath: '/tmp/p' },
      });
      vi.mocked(buildPromptContext).mockResolvedValueOnce({
        contextBlock: 'Learned from KB',
        rulesIncluded: 1,
        skillsIncluded: 0,
        knowledgeIncluded: 1,
        contextTokens: 100,
      });
      mockSpawnAgent.mockResolvedValue('Answer with context.');

      const result = await runExpertDiscussion({
        topic: 'Question',
        workspacePath: '/tmp/p',
        repo: 'o/r',
      });

      expect(result.summary).toContain('Answer with context');
      expect(buildPromptContext).toHaveBeenCalled();
    });

    it('should still return summary when codebase analysis throws', async () => {
      vi.mocked(analyzeCodebase).mockRejectedValueOnce(new Error('analysis failed'));
      mockSpawnAgent.mockResolvedValue('Answer without codebase context.');

      const result = await runExpertDiscussion({
        topic: 'Question',
        workspacePath: '/tmp/p',
        repo: 'o/r',
      });

      expect(result.summary).toContain('Answer without codebase context');
    });
  });

  describe('runAgentDebate', () => {
    it('should run debate rounds and produce vote results', async () => {
      let callCount = 0;
      mockSpawnAgent.mockImplementation(() => {
        callCount++;
        if (callCount <= 4) {
          return Promise.resolve(`Model perspective #${callCount}: this is my take.`);
        }
        return Promise.resolve('{"choice": "approach A", "reason": "most practical"}');
      });

      const progress: string[] = [];
      const result = await runAgentDebate({
        topic: 'Best approach for auth',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
        maxModels: 2,
        maxReplies: 2,
        modelPool: ['model-a', 'model-b'],
        onProgress: (m) => progress.push(m),
      });

      expect(result.votes).toHaveLength(2);
      expect(result.winner).toBeTruthy();
      expect(result.summaryMarkdown).toContain('Vote Results');
      expect(result.discussionUrl).toContain('discussions/1');
      expect(progress.length).toBeGreaterThan(0);
      // 2 models * 2 rounds = 4 debate calls + 2 vote calls = 6 total
      expect(mockSpawnAgent).toHaveBeenCalledTimes(6);
    });

    it('should throw when both modelPool param and config pool are empty', async () => {
      // Override config mock for this test — clear the pool
      const { config: cfg } = await import('../../config/index.js');
      const origPool = cfg.discuss.modelPool;
      (cfg.discuss as { modelPool: string[] }).modelPool = [];
      try {
        await expect(
          runAgentDebate({
            topic: 'Test',
            workspacePath: '/tmp/p',
            repo: 'o/r',
            modelPool: [],
          }),
        ).rejects.toThrow(/no models configured/i);
      } finally {
        (cfg.discuss as { modelPool: string[] }).modelPool = origPool as unknown as string[];
      }
    });

    it('should handle unparseable vote responses gracefully', async () => {
      mockSpawnAgent.mockResolvedValue('I think approach B is best because reasons.');

      const result = await runAgentDebate({
        topic: 'Test debate',
        workspacePath: '/tmp/project',
        repo: 'owner/repo',
        maxModels: 1,
        maxReplies: 1,
        modelPool: ['model-x'],
      });

      expect(result.votes).toHaveLength(1);
      expect(result.votes[0].reason).toContain('Could not parse');
    });

    it('should skip posting when skipPost is true', async () => {
      mockSpawnAgent.mockResolvedValue('{"choice":"A","reason":"good"}');

      const result = await runAgentDebate({
        topic: 'Test',
        workspacePath: '/tmp/p',
        repo: 'o/r',
        maxModels: 1,
        maxReplies: 1,
        modelPool: ['m1'],
        skipPost: true,
      });

      expect(result.discussionUrl).toBeUndefined();
      expect(mockCreateDiscussion).not.toHaveBeenCalled();
    });

    it('should include thread with comments and replies when discussion exists', async () => {
      mockListComments.mockImplementation(() =>
        Promise.resolve([
          {
            nodeId: 'C_1',
            author: 'model-a',
            body: 'First take',
            replies: [{ nodeId: 'R_1', author: 'model-b', body: 'I agree with nuance.' }],
          },
        ]),
      );
      mockSpawnAgent.mockImplementation(() =>
        Promise.resolve('{"choice": "approach A", "reason": "consensus"}'),
      );

      const result = await runAgentDebate({
        topic: 'Architecture',
        workspacePath: '/tmp/p',
        repo: 'o/r',
        maxModels: 2,
        maxReplies: 1,
        modelPool: ['model-a', 'model-b'],
      });

      expect(result.votes.length).toBeGreaterThanOrEqual(1);
      expect(mockListComments).toHaveBeenCalled();
    });

    it('should use replyToDiscussionComment when agent response starts with REPLY_TO and target has comments', async () => {
      const debateReturns = [
        'Model A initial take.',
        'Model B initial take.',
        'Model A follow-up.',
        'REPLY_TO: model-a\n\nI agree with model-a and add this.',
        '{"choice": "approach A", "reason": "consensus"}',
        '{"choice": "approach A", "reason": "consensus"}',
      ];
      let callCount = 0;
      mockSpawnAgent.mockImplementation(() =>
        Promise.resolve(debateReturns[Math.min(callCount++, debateReturns.length - 1)] ?? '{}'),
      );
      mockPostComment
        .mockResolvedValueOnce({ nodeId: 'C_modelA_1' })
        .mockResolvedValueOnce({ nodeId: 'C_modelB_1' })
        .mockResolvedValueOnce({ nodeId: 'C_modelA_2' });
      mockReplyComment.mockResolvedValueOnce({ nodeId: 'R_to_A' });

      const result = await runAgentDebate({
        topic: 'Debate with reply',
        workspacePath: '/tmp/p',
        repo: 'o/r',
        maxModels: 2,
        maxReplies: 2,
        modelPool: ['model-a', 'model-b'],
      });

      expect(result.votes).toHaveLength(2);
      expect(mockReplyComment).toHaveBeenCalledTimes(1);
      expect(mockReplyComment).toHaveBeenCalledWith(
        'D_1',
        expect.stringContaining('I agree with model-a'),
        expect.any(String),
      );
    });

    it('should throw when posting round comment fails', async () => {
      mockSpawnAgent
        .mockResolvedValueOnce('First perspective.')
        .mockResolvedValueOnce('{"choice": "A", "reason": "ok"}');
      mockPostComment.mockRejectedValueOnce(new Error('Post failed'));

      await expect(
        runAgentDebate({
          topic: 'T',
          workspacePath: '/tmp/p',
          repo: 'o/r',
          maxModels: 1,
          maxReplies: 1,
          modelPool: ['m1'],
        }),
      ).rejects.toThrow('Post failed');
    });

    it('should throw when posting vote summary comment fails', async () => {
      mockSpawnAgent.mockImplementation(() =>
        Promise.resolve('{"choice": "X", "reason": "because"}'),
      );
      mockPostComment
        .mockResolvedValueOnce({ nodeId: 'C1' })
        .mockResolvedValueOnce({ nodeId: 'C2' })
        .mockRejectedValueOnce(new Error('Vote summary post failed'));

      await expect(
        runAgentDebate({
          topic: 'T',
          workspacePath: '/tmp/p',
          repo: 'o/r',
          maxModels: 2,
          maxReplies: 1,
          modelPool: ['m1', 'm2'],
        }),
      ).rejects.toThrow('Vote summary post failed');
    });

    it('should not create discussion when skipPost is true', async () => {
      mockSpawnAgent
        .mockResolvedValueOnce('Model A view.')
        .mockResolvedValueOnce('Model B view.')
        .mockResolvedValueOnce('{"choice": "A", "reason": "ok"}')
        .mockResolvedValueOnce('{"choice": "A", "reason": "ok"}');

      const result = await runAgentDebate({
        topic: 'Debate topic',
        workspacePath: '/tmp/p',
        repo: 'o/r',
        maxModels: 2,
        maxReplies: 1,
        modelPool: ['model-a', 'model-b'],
        skipPost: true,
      });

      expect(result.votes).toHaveLength(2);
      expect(mockCreateDiscussion).not.toHaveBeenCalled();
    });

    it('should throw when createDiscussion fails in debate', async () => {
      mockCreateDiscussion.mockRejectedValueOnce(new Error('GitHub API error'));
      mockSpawnAgent.mockResolvedValueOnce('First take.');

      await expect(
        runAgentDebate({
          topic: 'Debate',
          workspacePath: '/tmp/p',
          repo: 'o/r',
          maxModels: 1,
          maxReplies: 1,
          modelPool: ['model-a'],
        }),
      ).rejects.toThrow('GitHub API error');
    });

    it('should run debate when codebase analysis throws (non-fatal context)', async () => {
      vi.mocked(analyzeCodebase).mockRejectedValueOnce(new Error('analysis failed'));
      mockSpawnAgent
        .mockResolvedValueOnce('Model A view.')
        .mockResolvedValueOnce('Model B view.')
        .mockResolvedValueOnce('{"choice": "A", "reason": "ok"}')
        .mockResolvedValueOnce('{"choice": "A", "reason": "ok"}');

      const result = await runAgentDebate({
        topic: 'Debate',
        workspacePath: '/tmp/p',
        repo: 'o/r',
        maxModels: 2,
        maxReplies: 1,
        modelPool: ['model-a', 'model-b'],
      });

      expect(result.votes).toHaveLength(2);
    });
  });
});
