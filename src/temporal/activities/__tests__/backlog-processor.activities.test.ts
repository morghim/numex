/**
 * Unit Tests for Backlog Processor Activities
 * Tests prepareTaskForBacklogItemActivity and sync/process helpers
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

vi.mock('../../services/task.service.js', () => ({
  taskService: {
    getTasksByProject: vi.fn(),
    createTask: vi.fn(),
  },
}));

import { projectService } from '../../services/project.service.js';
import { taskService } from '../../services/task.service.js';
import {
  prepareTaskForBacklogItemActivity,
  type PrepareTaskForBacklogItemResult,
} from '../backlog-processor.activities.js';

describe('Backlog Processor Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('prepareTaskForBacklogItemActivity', () => {
    it('returns workspacePath and taskId when project and existing task found', async () => {
      const repo = 'owner/repo';
      const project = {
        project: {
          id: 'proj-1',
          workspacePath: '/workspaces/repo',
          githubRepo: repo,
        },
      };
      const existingTask = { id: 'task-42', githubIssueNumber: 1 };

      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(project as any);
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([existingTask] as any);

      const result = await prepareTaskForBacklogItemActivity({
        repository: repo,
        issueNumber: 1,
        title: 'Fix bug',
        body: 'Description',
      });

      expect(result).toEqual<PrepareTaskForBacklogItemResult>({
        workspacePath: '/workspaces/repo',
        taskId: 'task-42',
      });
      expect(projectService.getProjectByGithubRepo).toHaveBeenCalledWith(repo);
      expect(taskService.getTasksByProject).toHaveBeenCalledWith('/workspaces/repo');
      expect(taskService.createTask).not.toHaveBeenCalled();
    });

    it('creates task when none exists for issue and returns workspacePath and taskId', async () => {
      const repo = 'owner/repo';
      const project = {
        project: {
          id: 'proj-1',
          workspacePath: '/workspaces/repo',
          githubRepo: repo,
        },
      };
      const newTask = { id: 'task-new', githubIssueNumber: 2 };

      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(project as any);
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([]);
      vi.mocked(taskService.createTask).mockResolvedValue(newTask as any);

      const result = await prepareTaskForBacklogItemActivity({
        repository: repo,
        issueNumber: 2,
        title: 'New issue',
        body: 'Body',
      });

      expect(result).toEqual({ workspacePath: '/workspaces/repo', taskId: 'task-new' });
      expect(taskService.createTask).toHaveBeenCalledWith(
        '/workspaces/repo',
        expect.objectContaining({
          projectId: 'proj-1',
          githubIssueNumber: 2,
          title: 'New issue',
          description: 'Body',
          state: 'BACKLOG',
          priority: 'MEDIUM',
        }),
        expect.any(Object)
      );
    });

    it('throws when project not found for repo', async () => {
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);

      await expect(
        prepareTaskForBacklogItemActivity({
          repository: 'unknown/repo',
          issueNumber: 1,
          title: 'T',
          body: '',
        })
      ).rejects.toThrow('Project not found for repo unknown/repo');

      expect(taskService.getTasksByProject).not.toHaveBeenCalled();
    });

    it('throws when project has no githubRepo configured', async () => {
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
        project: { id: 'p1', workspacePath: '/w', githubRepo: null },
      } as any);

      await expect(
        prepareTaskForBacklogItemActivity({
          repository: 'owner/repo',
          issueNumber: 1,
          title: 'T',
          body: '',
        })
      ).rejects.toThrow('GitHub repo not configured for this project');
    });

    it('calls createTask with caller context when creating new task', async () => {
      const repo = 'org/repo';
      const project = {
        project: {
          id: 'proj-1',
          workspacePath: '/ws/repo',
          githubRepo: repo,
        },
      };
      const newTask = { id: 'task-99', githubIssueNumber: 3 };

      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(project as any);
      vi.mocked(taskService.getTasksByProject).mockResolvedValue([]);
      vi.mocked(taskService.createTask).mockResolvedValue(newTask as any);

      await prepareTaskForBacklogItemActivity({
        repository: repo,
        issueNumber: 3,
        title: 'Issue 3',
        body: 'Body text',
      });

      expect(taskService.createTask).toHaveBeenCalledWith(
        '/ws/repo',
        expect.any(Object),
        expect.objectContaining({
          workflowName: 'processBacklogWorkflow',
          activityName: 'prepareTaskForBacklogItemActivity',
          source: 'temporal-activity',
          workspaceSource: 'project.project.workspacePath',
          additionalInfo: { issueNumber: 3, repo },
        })
      );
    });
  });
});
