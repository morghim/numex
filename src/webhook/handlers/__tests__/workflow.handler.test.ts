/**
 * Unit tests for workflow.handler — startAgentWorkflowForIssue (critical path)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { startAgentWorkflowForIssue } from '../workflow.handler';

const mockWorkflowStart = vi.fn().mockResolvedValue(undefined);
const mockCreateTemporalClient = vi.fn().mockResolvedValue({
  workflow: { start: mockWorkflowStart },
});

const mockGetProjectByWorkspace = vi.fn();
const mockGetProjectByGithubRepo = vi.fn();
const mockGetTasksByProject = vi.fn();
const mockCreateTask = vi.fn();

vi.mock('../../../container.js', () => ({
  container: {
    config: { workspacePath: '/default/workspace' },
    taskService: {
      getTasksByProject: (path: string) => mockGetTasksByProject(path),
      createTask: (...args: unknown[]) => mockCreateTask(...args),
    },
    projectService: {
      getProjectByWorkspace: (path: string) => mockGetProjectByWorkspace(path),
      getProjectByGithubRepo: (repo: string) => mockGetProjectByGithubRepo(repo),
    },
  },
}));

vi.mock('../../../temporal/client.js', () => ({
  createTemporalClient: () => mockCreateTemporalClient(),
}));

vi.mock('../../../temporal/workflows/index.js', () => ({
  agentCoordinationWorkflow: Symbol('agentCoordinationWorkflow'),
}));

vi.mock('../../../config/temporal.config.js', () => ({
  getTemporalConfig: () => ({ taskQueue: 'test-queue' }),
  getTemporalTimeoutConfig: () => ({
    agentActivityTimeoutMs: 60000,
    agentProcessTimeoutMs: 300000,
    verifyBuildTimeoutMs: 600000,
    verifyLintTimeoutMs: 300000,
  }),
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

describe('workflow.handler', () => {
  const defaultIssue = { title: 'Test', body: 'Body', number: 42, state: 'open', url: 'https://github.com/o/r/issues/42' };
  const defaultProject = {
    project: {
      id: 'proj-1',
      workspacePath: '/workspace/path',
      githubRepo: 'owner/repo',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProjectByWorkspace.mockResolvedValue(null);
    mockGetProjectByGithubRepo.mockResolvedValue(null);
    mockGetTasksByProject.mockResolvedValue([]);
    mockCreateTask.mockImplementation(async (_path: string, input: { githubIssueNumber: number; title: string; description: string }) => ({
      id: 'task-1',
      githubIssueNumber: input.githubIssueNumber,
      title: input.title,
      description: input.description,
    }));
  });

  describe('startAgentWorkflowForIssue', () => {
    it('throws when issue is null', async () => {
      await expect(
        startAgentWorkflowForIssue('owner/repo', 42, undefined as any)
      ).rejects.toThrow('Issue is required to start agent workflow');
      expect(mockGetProjectByWorkspace).not.toHaveBeenCalled();
    });

    it('throws when issue is missing (falsy)', async () => {
      await expect(
        startAgentWorkflowForIssue('owner/repo', 42, null as any)
      ).rejects.toThrow('Issue is required to start agent workflow');
    });

    it('throws when project not found by workspace nor by repo', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(null);
      mockGetProjectByGithubRepo.mockResolvedValue(null);

      await expect(
        startAgentWorkflowForIssue('owner/repo', 42, defaultIssue)
      ).rejects.toThrow(/Project not found for workspace/);
    });

    it('throws when project has no githubRepo', async () => {
      mockGetProjectByWorkspace.mockResolvedValue({
        project: { id: 'p1', workspacePath: '/w', githubRepo: null },
      });

      await expect(
        startAgentWorkflowForIssue('owner/repo', 42, defaultIssue)
      ).rejects.toThrow('GitHub repo not configured for this project');
    });

    it('resolves project by workspace and starts workflow', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([]);

      const workflowId = await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue);

      expect(workflowId).toMatch(/^issue-42-\d+$/);
      expect(mockGetProjectByGithubRepo).not.toHaveBeenCalled();
      expect(mockCreateTask).toHaveBeenCalledWith(
        '/workspace/path',
        expect.objectContaining({
          projectId: 'proj-1',
          githubIssueNumber: 42,
          title: 'Test',
          description: 'Body',
        }),
        expect.any(Object)
      );
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      const [workflow, opts] = mockWorkflowStart.mock.calls[0];
      expect(opts.workflowId).toBe(workflowId);
      expect(opts.args[0].taskId).toBe('task-1');
      expect(opts.args[0].workspacePath).toBe('/workspace/path');
      expect(opts.args[0].prompt).toBe('Body');
    });

    it('resolves project by repo when workspace returns null', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(null);
      mockGetProjectByGithubRepo.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([]);

      const workflowId = await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue);

      expect(workflowId).toMatch(/^issue-42-\d+$/);
      expect(mockGetProjectByGithubRepo).toHaveBeenCalledWith('owner/repo');
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart.mock.calls[0][1].args[0].workspacePath).toBe('/workspace/path');
    });

    it('uses existing task when one matches issue number', async () => {
      const existingTask = { id: 'existing-task', githubIssueNumber: 42, title: 'Test', description: 'Body' };
      mockGetProjectByWorkspace.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([existingTask]);

      await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue);

      expect(mockCreateTask).not.toHaveBeenCalled();
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart.mock.calls[0][1].args[0].taskId).toBe('existing-task');
    });

    it('uses promptOverride when provided', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([]);

      await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue, ' Custom prompt override ');

      expect(mockWorkflowStart.mock.calls[0][1].args[0].prompt).toBe('Custom prompt override');
    });

    it('uses issue body when no promptOverride', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([{ id: 't1', githubIssueNumber: 42 }]);

      await startAgentWorkflowForIssue('owner/repo', 42, { ...defaultIssue, body: 'Issue body here' });

      expect(mockWorkflowStart.mock.calls[0][1].args[0].prompt).toBe('Issue body here');
    });

    it('passes triggerCommand to workflow args', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([]);

      await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue, undefined, '/plan');

      expect(mockWorkflowStart.mock.calls[0][1].args[0].triggerCommand).toBe('/plan');
    });

    it('uses providedWorkspacePath as candidate path for project lookup', async () => {
      mockGetProjectByWorkspace.mockResolvedValue(null);
      mockGetProjectByGithubRepo.mockResolvedValue(defaultProject);
      mockGetTasksByProject.mockResolvedValue([]);

      await startAgentWorkflowForIssue('owner/repo', 42, defaultIssue, undefined, undefined, '/custom/workspace');

      expect(mockGetProjectByWorkspace).toHaveBeenCalledWith('/custom/workspace');
    });
  });
});
