/**
 * Unit Tests for Webhook Server
 * Tests for webhook handler functions in webhook-server.ts
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  startAgentWorkflowForIssue,
  handleMentionCommandFromIssueComment,
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
} from './webhook-server.js';

// Mock all dependencies
vi.mock('./config/index.js', () => ({
  config: {
    workspacePath: '/test/workspace',
  },
}));

vi.mock('./services/session-manager.js', () => ({
  sessionManager: {
    getSessionInfo: vi.fn(),
    saveSession: vi.fn(),
    loadSessions: vi.fn(() => ({})),
  },
}));

vi.mock('./services/workspace-snapshot.js', () => ({
  workspaceSnapshot: {
    createSnapshot: vi.fn(),
    createTempSnapshot: vi.fn(),
    cleanup: vi.fn(),
  },
}));

vi.mock('./services/github.js', () => ({
  githubService: {
    postComment: vi.fn(),
    postPRComment: vi.fn(),
    postErrorComment: vi.fn(),
    createDraftPullRequest: vi.fn(),
    updatePullRequestFromWorkspace: vi.fn(),
    shouldCreatePR: vi.fn(),
  },
}));

vi.mock('./services/agent.js', () => ({
  agentService: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

vi.mock('./services/pr-reviewer.js', () => ({
  prReviewer: {
    reviewPullRequest: vi.fn(),
    implementFeature: vi.fn(),
    autoFixBugs: vi.fn(),
  },
}));

vi.mock('./services/pr-reviewer-enhanced.js', () => ({
  enhancedPRReviewer: {
    reviewPullRequest: vi.fn(),
  },
}));

vi.mock('./services/task.service.js', () => ({
  taskService: {
    getTasksByProject: vi.fn(),
    createTask: vi.fn(),
  },
}));

vi.mock('./services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

vi.mock('./services/command-run.service.js', () => ({
  commandRunService: {
    getRecentByTarget: vi.fn(),
    getByKey: vi.fn(),
    start: vi.fn(),
    markDone: vi.fn(),
  },
  buildCommandKey: vi.fn((repo, type, num, cmd) => `${repo}:${type}:${num}:${cmd}`),
}));

vi.mock('./services/todo.service.js', () => ({
  todoService: {
    getTodosByTask: vi.fn(),
    createTodosFromPlan: vi.fn(),
  },
}));

vi.mock('./utils/shell.js', () => ({
  execCommand: vi.fn(),
  escapeShell: vi.fn((str) => str),
}));

vi.mock('./temporal/client.js', () => ({
  createTemporalClient: vi.fn(),
}));

vi.mock('./temporal/workflows/index.js', () => ({
  agentCoordinationWorkflow: vi.fn(),
  todoLoopWorkflow: vi.fn(),
}));

vi.mock('./config/temporal.config.js', () => ({
  getTemporalConfig: vi.fn(() => ({
    taskQueue: 'test-queue',
  })),
  getTemporalTimeoutConfig: vi.fn(() => ({
    agentActivityTimeoutMs: 300000,
    agentProcessTimeoutMs: 600000,
  })),
}));

vi.mock('./temporal/activities/github.activities.js', () => ({
  getPRFilesSummaryActivity: vi.fn(),
  getIssueDetailsForPromptActivity: vi.fn(),
  getPRDetailsActivity: vi.fn(),
}));

// Import mocked modules
import { sessionManager } from './services/session-manager.js';
import { workspaceSnapshot } from './services/workspace-snapshot.js';
import { githubService } from './services/github.js';
import { agentService } from './services/agent.js';
import { prReviewer } from './services/pr-reviewer.js';
import { taskService } from './services/task.service.js';
import { projectService } from './services/project.service.js';
import { commandRunService } from './services/command-run.service.js';
import { todoService } from './services/todo.service.js';
import { execCommand } from './utils/shell.js';
import { createTemporalClient } from './temporal/client.js';

describe('Webhook Server', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUBAGENT_COMPLEXITY_THRESHOLD = '5';
    process.env.ENABLE_SUBAGENTS = 'true';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('startAgentWorkflowForIssue', () => {
    const mockIssue = {
      number: 123,
      title: 'Test Issue',
      body: 'Test issue body',
    };

    const mockProject = {
      project: {
        id: 'project-1',
        githubRepo: 'owner/repo',
      },
    };

    const mockTask = {
      id: 'task-1',
      githubIssueNumber: 123,
      title: 'Test Issue',
    };

    const mockTemporalClient = {
      workflow: {
        start: vi.fn(),
      },
    };

    beforeEach(() => {
      vi.mocked(createTemporalClient).mockResolvedValue(mockTemporalClient as any);
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject as any);
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([mockTask] as any);
      vi.mocked(todoService.getTodosByTask).mockResolvedValue([]);
    });

    it('should start agent workflow for existing task', async () => {
      const workflowId = await startAgentWorkflowForIssue('owner/repo', 123, mockIssue);

      expect(projectService.getProjectByWorkspace).toHaveBeenCalledWith('/test/workspace');
      expect(taskService.getTasksByProject).toHaveBeenCalledWith('/test/workspace');
      expect(createTemporalClient).toHaveBeenCalled();
      expect(mockTemporalClient.workflow.start).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          taskQueue: 'test-queue',
          workflowId: expect.stringContaining('issue-123-'),
        })
      );
      expect(workflowId).toBeDefined();
    });

    it('should create task if it does not exist', async () => {
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([]);

      const newTask = { ...mockTask, id: 'task-2' };
      vi.mocked(taskService.createTask).mockResolvedValue(newTask as any);

      await startAgentWorkflowForIssue('owner/repo', 123, mockIssue);

      expect(taskService.createTask).toHaveBeenCalledWith(
        '/test/workspace',
        expect.objectContaining({
          githubIssueNumber: 123,
          title: 'Test Issue',
          description: 'Test issue body',
        })
      );
    });

    it('should throw error if project not found', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

      await expect(
        startAgentWorkflowForIssue('owner/repo', 123, mockIssue)
      ).rejects.toThrow('Project not found for workspace');
    });

    it('should throw error if GitHub repo not configured', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: {
          id: 'project-1',
          githubRepo: null,
        },
      } as any);

      await expect(
        startAgentWorkflowForIssue('owner/repo', 123, mockIssue)
      ).rejects.toThrow('GitHub repo not configured for this project');
    });

    it('should use prompt override when provided', async () => {
      const customPrompt = 'Custom prompt text';
      await startAgentWorkflowForIssue('owner/repo', 123, mockIssue, customPrompt);

      expect(mockTemporalClient.workflow.start).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          args: [
            expect.objectContaining({
              prompt: customPrompt,
            }),
          ],
        })
      );
    });

    it('should start todo loop workflow when todos exist', async () => {
      const mockTodos = [
        { id: 'todo-1', title: 'Todo 1' },
        { id: 'todo-2', title: 'Todo 2' },
      ];
      vi.mocked(todoService.getTodosByTask).mockResolvedValue(mockTodos as any);

      await startAgentWorkflowForIssue('owner/repo', 123, mockIssue);

      expect(mockTemporalClient.workflow.start).toHaveBeenCalledTimes(2); // agent workflow + todo loop
      expect(mockTemporalClient.workflow.start).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          workflowId: expect.stringContaining('todo-loop-task-1-'),
        })
      );
    });

    it('should not fail if todo loop workflow start fails', async () => {
      vi.mocked(todoService.getTodosByTask).mockResolvedValue([{ id: 'todo-1' }] as any);
      vi.mocked(mockTemporalClient.workflow.start).mockRejectedValueOnce(new Error('Todo workflow error'));

      // Should not throw
      await expect(startAgentWorkflowForIssue('owner/repo', 123, mockIssue)).resolves.toBeDefined();
    });
  });

  describe('handleMentionCommandFromIssueComment', () => {
    const mockPayload = {
      repo: 'owner/repo',
      issue: {
        number: 123,
        title: 'Test Issue',
        pull_request: null,
      },
      comment: {
        id: 'comment-1',
        body: '@numrh-saas /plan',
        user: {
          login: 'testuser',
          type: 'User',
        },
        html_url: 'https://github.com/owner/repo/issues/123#issuecomment-1',
      },
    };

    beforeEach(() => {
      vi.mocked(commandRunService.getRecentByTarget).mockResolvedValue([]);
      vi.mocked(commandRunService.getByKey).mockResolvedValue(null);
      vi.mocked(commandRunService.start).mockResolvedValue({
        id: 'run-1',
        command: '/plan',
        status: 'processing',
      } as any);
      vi.mocked(githubService.postComment).mockResolvedValue(undefined);
      vi.mocked(agentService.spawnAgentAndCollectResponse).mockResolvedValue('Plan response');
    });

    it('should handle /status command', async () => {
      const payload = {
        ...mockPayload,
        comment: {
          ...mockPayload.comment,
          body: '@numrh-saas /status',
        },
      };

      const recentRuns = [
        {
          command: '/plan',
          status: 'completed',
          resultUrl: 'https://example.com/result',
          createdAt: new Date('2024-01-01'),
        },
      ];
      vi.mocked(commandRunService.getRecentByTarget).mockResolvedValue(recentRuns as any);

      await handleMentionCommandFromIssueComment(payload);

      expect(commandRunService.getRecentByTarget).toHaveBeenCalled();
      expect(githubService.postComment).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.stringContaining('Status')
      );
      expect(commandRunService.start).not.toHaveBeenCalled();
    });

    it('should handle /rerun command', async () => {
      const payload = {
        ...mockPayload,
        comment: {
          ...mockPayload.comment,
          body: '@numrh-saas /rerun',
        },
      };

      const recentRuns = [
        {
          command: '/plan',
          status: 'completed',
          resultUrl: null,
          createdAt: new Date('2024-01-01'),
        },
      ];
      vi.mocked(commandRunService.getRecentByTarget).mockResolvedValue(recentRuns as any);

      await handleMentionCommandFromIssueComment(payload);

      expect(commandRunService.start).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          command: '/plan',
          forceNew: true,
        })
      );
      expect(githubService.postComment).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.stringContaining('Rerun started')
      );
    });

    it('should handle /rerun with no previous command', async () => {
      const payload = {
        ...mockPayload,
        comment: {
          ...mockPayload.comment,
          body: '@numrh-saas /rerun',
        },
      };

      vi.mocked(commandRunService.getRecentByTarget).mockResolvedValue([]);

      await handleMentionCommandFromIssueComment(payload);

      expect(githubService.postComment).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.stringContaining('Nothing to rerun')
      );
      expect(commandRunService.start).not.toHaveBeenCalled();
    });

    it('should skip if comment is from bot', async () => {
      const payload = {
        ...mockPayload,
        comment: {
          ...mockPayload.comment,
          user: {
            login: 'bot[bot]',
            type: 'Bot',
          },
        },
      };

      await handleMentionCommandFromIssueComment(payload);

      expect(commandRunService.start).not.toHaveBeenCalled();
      expect(githubService.postComment).not.toHaveBeenCalled();
    });

    it('should skip if comment contains command-run marker', async () => {
      const payload = {
        ...mockPayload,
        comment: {
          ...mockPayload.comment,
          body: '@numrh-saas /plan\n\n<!-- numrh-saas:command-run -->',
        },
      };

      await handleMentionCommandFromIssueComment(payload);

      expect(commandRunService.start).not.toHaveBeenCalled();
    });

    it('should handle idempotency check', async () => {
      const existingRun = {
        id: 'run-existing',
        command: '/plan',
        status: 'processing',
      };
      vi.mocked(commandRunService.getByKey).mockResolvedValue(existingRun as any);

      await handleMentionCommandFromIssueComment(mockPayload);

      expect(githubService.postComment).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.stringContaining('Already processed')
      );
      expect(commandRunService.start).not.toHaveBeenCalled();
    });

    it('should handle /plan command', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify({
          title: 'Test Issue',
          body: 'Test body',
          url: 'https://github.com/owner/repo/issues/123',
        }),
        stderr: '',
        exitCode: 0,
      } as any);

      const { getIssueDetailsForPromptActivity } = await import('./temporal/activities/github.activities.js');
      vi.mocked(getIssueDetailsForPromptActivity).mockResolvedValue({
        title: 'Test Issue',
        body: 'Test body',
        url: 'https://github.com/owner/repo/issues/123',
      });

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: { id: 'project-1' },
      } as any);
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([]);
      vi.mocked(taskService.createTask).mockResolvedValue({
        id: 'task-1',
        githubIssueNumber: 123,
      } as any);
      vi.mocked(todoService.createTodosFromPlan).mockResolvedValue([]);

      await handleMentionCommandFromIssueComment(mockPayload);

      expect(agentService.spawnAgentAndCollectResponse).toHaveBeenCalled();
      expect(githubService.postComment).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.stringContaining('Plan')
      );
      expect(commandRunService.markDone).toHaveBeenCalled();
    });
  });

  describe('handleIssueComment', () => {
    const mockRepo = 'owner/repo';
    const mockIssueNum = 123;
    const mockComment = {
      id: 'comment-1',
      body: 'Test comment',
      user: {
        login: 'testuser',
        type: 'User',
      },
      html_url: 'https://github.com/owner/repo/issues/123#issuecomment-1',
    };

    beforeEach(() => {
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(null);
      vi.mocked(workspaceSnapshot.createTempSnapshot).mockResolvedValue('/test/snapshot');
      vi.mocked(agentService.spawnAgentAndCollectResponse).mockResolvedValue('Agent response');
      vi.mocked(githubService.postComment).mockResolvedValue(undefined);
    });

    it('should skip bot comments', async () => {
      const botComment = {
        ...mockComment,
        user: {
          login: 'bot[bot]',
          type: 'Bot',
        },
      };

      await handleIssueComment(mockRepo, mockIssueNum, botComment);

      expect(agentService.spawnAgentAndCollectResponse).not.toHaveBeenCalled();
    });

    it('should skip comments with command-run marker', async () => {
      const markedComment = {
        ...mockComment,
        body: 'Test comment\n\n<!-- numrh-saas:command-run -->',
      };

      await handleIssueComment(mockRepo, mockIssueNum, markedComment);

      expect(agentService.spawnAgentAndCollectResponse).not.toHaveBeenCalled();
    });

    it('should skip mention commands', async () => {
      const mentionComment = {
        ...mockComment,
        body: '@numrh-saas /plan',
      };

      await handleIssueComment(mockRepo, mockIssueNum, mentionComment);

      expect(agentService.spawnAgentAndCollectResponse).not.toHaveBeenCalled();
    });

    it('should process regular comment', async () => {
      await handleIssueComment(mockRepo, mockIssueNum, mockComment);

      expect(workspaceSnapshot.createTempSnapshot).toHaveBeenCalledWith(mockRepo, mockIssueNum);
      expect(agentService.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Test comment',
        '/test/snapshot',
        expect.any(Object)
      );
      expect(githubService.postComment).toHaveBeenCalledWith(
        mockRepo,
        mockIssueNum,
        expect.stringContaining('Agent Update')
      );
    });

    it('should use existing session if available', async () => {
      const sessionInfo = {
        sessionId: 'session-123',
        snapshotWorkspacePath: '/test/existing-snapshot',
      };
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(sessionInfo as any);

      await handleIssueComment(mockRepo, mockIssueNum, mockComment);

      expect(workspaceSnapshot.createTempSnapshot).not.toHaveBeenCalled();
      expect(agentService.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Test comment',
        '/test/existing-snapshot',
        expect.objectContaining({
          resumeSessionId: 'session-123',
        })
      );
    });

    it('should handle explicit PR creation request', async () => {
      const prRequestComment = {
        ...mockComment,
        body: 'Please create PR',
      };

      const sessionInfo = {
        sessionId: 'session-123',
        snapshotWorkspacePath: '/test/snapshot',
      };
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(sessionInfo as any);
      vi.mocked(githubService.createDraftPullRequest).mockResolvedValue({
        number: 456,
        url: 'https://github.com/owner/repo/pull/456',
      } as any);

      await handleIssueComment(mockRepo, mockIssueNum, prRequestComment);

      expect(githubService.createDraftPullRequest).toHaveBeenCalled();
      expect(githubService.postComment).toHaveBeenCalledWith(
        mockRepo,
        mockIssueNum,
        expect.stringContaining('Pull Request Created')
      );
    });

    it('should handle errors gracefully', async () => {
      const error = new Error('Test error');
      vi.mocked(agentService.spawnAgentAndCollectResponse).mockRejectedValue(error);

      await handleIssueComment(mockRepo, mockIssueNum, mockComment);

      expect(githubService.postComment).toHaveBeenCalledWith(
        mockRepo,
        mockIssueNum,
        expect.stringContaining('Error processing comment')
      );
    });

    it('should truncate long responses', async () => {
      const longResponse = 'x'.repeat(60000);
      vi.mocked(agentService.spawnAgentAndCollectResponse).mockResolvedValue(longResponse);

      await handleIssueComment(mockRepo, mockIssueNum, mockComment);

      expect(githubService.postComment).toHaveBeenCalledWith(
        mockRepo,
        mockIssueNum,
        expect.stringContaining('truncated')
      );
    });
  });

  describe('handlePullRequest', () => {
    const mockRepo = 'owner/repo';
    const mockPR = {
      number: 456,
      title: 'Test PR',
      body: 'Test PR body',
      state: 'open',
    };

    beforeEach(() => {
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(null);
      vi.mocked(githubService.postPRComment).mockResolvedValue(undefined);
      vi.mocked(githubService.postErrorComment).mockResolvedValue(undefined);
    });

    it('should handle PR opened event', async () => {
      await handlePullRequest(mockRepo, mockPR, 'opened');

      // Should not throw
      expect(true).toBe(true);
    });

    it('should handle PR with linked issue', async () => {
      const prWithIssue = {
        ...mockPR,
        body: 'Fixes #123',
      };

      const sessionInfo = {
        sessionId: 'session-123',
        snapshotWorkspacePath: '/test/snapshot',
      };
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(sessionInfo as any);

      await handlePullRequest(mockRepo, prWithIssue, 'opened');

      expect(sessionManager.getSessionInfo).toHaveBeenCalledWith(mockRepo, 123);
    });

    it('should handle feature implementation request', async () => {
      const prWithFeature = {
        ...mockPR,
        body: 'Implement new feature',
      };

      const sessionInfo = {
        sessionId: 'session-123',
        snapshotWorkspacePath: '/test/snapshot',
      };
      vi.mocked(sessionManager.getSessionInfo).mockResolvedValue(sessionInfo as any);
      vi.mocked(prReviewer.implementFeature).mockResolvedValue('Implementation prompt' as any);
      vi.mocked(agentService.spawnAgentAndCollectResponse).mockResolvedValue('Implementation done');

      await handlePullRequest(mockRepo, prWithFeature, 'opened');

      expect(prReviewer.implementFeature).toHaveBeenCalled();
      expect(agentService.spawnAgentAndCollectResponse).toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      const error = new Error('Test error');
      vi.mocked(prReviewer.implementFeature).mockRejectedValue(error);

      await handlePullRequest(mockRepo, mockPR, 'opened');

      expect(githubService.postErrorComment).toHaveBeenCalled();
    });
  });

  describe('handlePRReview', () => {
    const mockRepo = 'owner/repo';
    const mockPR = {
      number: 456,
      title: 'Test PR',
    };

    const mockReviewData = {
      comment: {
        body: 'Please implement this feature',
      },
    };

    beforeEach(() => {
      vi.mocked(githubService.postPRComment).mockResolvedValue(undefined);
    });

    it('should handle PR review comment', async () => {
      await handlePRReview(mockRepo, mockPR, mockReviewData);

      // Should not throw
      expect(true).toBe(true);
    });

    it('should handle review without comment', async () => {
      const reviewWithoutComment = {
        review: {
          body: 'Review comment',
        },
      };

      await handlePRReview(mockRepo, mockPR, reviewWithoutComment);

      // Should not throw
      expect(true).toBe(true);
    });

    it('should handle empty review data', async () => {
      await handlePRReview(mockRepo, mockPR, {});

      // Should not throw
      expect(true).toBe(true);
    });

    it('should handle errors gracefully', async () => {
      const error = new Error('Test error');
      vi.mocked(githubService.postPRComment).mockRejectedValue(error);

      // Should not throw
      await expect(handlePRReview(mockRepo, mockPR, mockReviewData)).resolves.not.toThrow();
    });
  });
});
