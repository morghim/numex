/**
 * Unit tests for create-issues-from-plan activity (Issue #90).
 * Mocked GitHub, planValidationService, container (project, task, todo services).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockGetOrSetWithTimeout = vi.fn();
const mockGetProjectByWorkspace = vi.fn();
const mockGetTasksByProject = vi.fn();
const mockGetTodosByTask = vi.fn();
const mockCreateIssue = vi.fn();
const mockCreateIssueAndAddToBacklog = vi.fn();
const mockListIssuesWithParentLink = vi.fn();
const mockPostComment = vi.fn();

vi.mock('../../../config/index.js', () => ({
  config: { enableCreateIssuesFromPlan: true, createGitHubIssuesFromPlan: true },
}));

vi.mock('../../../services/plan-validation.service.js', () => ({
  planValidationService: {
    getOrSetWithTimeout: (...args: unknown[]) => mockGetOrSetWithTimeout(...args),
  },
}));

vi.mock('../../../services/github-project-backlog.service.js', () => ({
  githubProjectBacklogService: {
    createIssueAndAddToBacklog: (...args: unknown[]) =>
      mockCreateIssueAndAddToBacklog(...args),
  },
}));

vi.mock('../../../container.js', () => ({
  container: {
    projectService: {
      getProjectByWorkspace: (path: string) => mockGetProjectByWorkspace(path),
    },
    taskService: {
      getTasksByProject: (path: string) => mockGetTasksByProject(path),
    },
    todoService: {
      getTodosByTask: (path: string, taskId: string) =>
        mockGetTodosByTask(path, taskId),
    },
    github: {
      createIssue: (repo: string, title: string, body: string) =>
        mockCreateIssue(repo, title, body),
      listIssuesWithParentLink: (repo: string, parentNum: number) =>
        mockListIssuesWithParentLink(repo, parentNum),
      postComment: (repo: string, issueNum: number, body: string) =>
        mockPostComment(repo, issueNum, body),
    },
  },
}));

vi.mock('../../../utils/workspace-path.js', () => ({
  mapWorkspacePath: (p: string) => p,
}));

import { config } from '../../../config/index.js';
import { createIssuesFromPlanActivity } from '../create-issues-from-plan.activities.js';

const baseInput = {
  workspacePath: '/workspace',
  repo: 'owner/repo',
  parentIssueNumber: 90,
};

const mockProject = {
  project: {
    id: 'proj-1',
    githubProjectNumber: null as number | null,
    githubProjectOwner: 'owner',
  },
};

const mockTask = { id: 'task-1', githubIssueNumber: 90, title: 'Issue #90' };

describe('createIssuesFromPlanActivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProjectByWorkspace.mockResolvedValue(mockProject);
    mockGetTasksByProject.mockResolvedValue([mockTask]);
    mockGetOrSetWithTimeout.mockResolvedValue({ result: 'approved', reason: null });
    mockGetTodosByTask.mockResolvedValue([
      { id: 'todo-1', title: 'Step 1', description: 'Do thing' },
      { id: 'todo-2', title: 'Step 2', description: '' },
    ]);
    mockListIssuesWithParentLink.mockResolvedValue([]);
  });

  it('returns project_not_found when project is null', async () => {
    mockGetProjectByWorkspace.mockResolvedValue(null);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'project_not_found' });
  });

  it('returns task_not_found when no task matches parent issue number', async () => {
    mockGetTasksByProject.mockResolvedValue([{ id: 'other', githubIssueNumber: 1 }]);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'task_not_found' });
  });

  it('returns no_validation_record_or_pending when decision is null', async () => {
    mockGetOrSetWithTimeout.mockResolvedValue(null);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({
      created: 0,
      issueNumbers: [],
      reason: 'no_validation_record_or_pending',
    });
  });

  it('returns reason when validation result is not approved', async () => {
    mockGetOrSetWithTimeout.mockResolvedValue({
      result: 'rejected',
      reason: 'Gaps found',
    });

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'rejected' });
  });

  it('posts comment and does not create issues when skipped due to timeout (skip-create)', async () => {
    mockGetOrSetWithTimeout.mockResolvedValue({
      result: 'skipped',
      resultAt: new Date().toISOString(),
      reason: 'Timeout after 60m; applied skip-create',
      fromTimeout: true,
    });
    mockPostComment.mockResolvedValue(undefined);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'skipped' });
    expect(mockPostComment).toHaveBeenCalledTimes(1);
    expect(mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      90,
      expect.stringContaining('Plan validation timed out')
    );
    expect(mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      90,
      expect.stringContaining('PLAN_VALIDATION_SKIP_IF_TIMEOUT=skip-create')
    );
    expect(mockCreateIssue).not.toHaveBeenCalled();
  });

  it('returns created 0 when todos array is empty', async () => {
    mockGetTodosByTask.mockResolvedValue([]);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [] });
  });

  it('calls github.createIssue (mocked) when no project number and creates issues', async () => {
    mockCreateIssue.mockResolvedValueOnce(101).mockResolvedValueOnce(102);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(mockCreateIssue).toHaveBeenCalledTimes(2);
    expect(mockCreateIssue).toHaveBeenCalledWith(
      'owner/repo',
      'Step 1',
      expect.stringContaining('Parent: #90')
    );
    expect(mockCreateIssue).toHaveBeenCalledWith(
      'owner/repo',
      'Step 2',
      expect.stringContaining('Parent: #90')
    );
    expect(out.created).toBe(2);
    expect(out.issueNumbers).toEqual([101, 102]);
  });

  it('calls createIssueAndAddToBacklog when project has githubProjectNumber', async () => {
    mockGetProjectByWorkspace.mockResolvedValue({
      project: {
        id: 'proj-1',
        githubProjectNumber: 2,
        githubProjectOwner: 'owner',
      },
    });
    mockCreateIssueAndAddToBacklog
      .mockResolvedValueOnce({ success: true, issueNumber: 201 })
      .mockResolvedValueOnce({ success: true, issueNumber: 202 });

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(mockCreateIssueAndAddToBacklog).toHaveBeenCalledTimes(2);
    expect(mockCreateIssue).not.toHaveBeenCalled();
    expect(out.created).toBe(2);
    expect(out.issueNumbers).toEqual([201, 202]);
  });

  it('returns reason disabled and skips project/validation when enableCreateIssuesFromPlan is false', async () => {
    (config as { enableCreateIssuesFromPlan?: boolean }).enableCreateIssuesFromPlan = false;

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'disabled' });
    expect(mockGetProjectByWorkspace).not.toHaveBeenCalled();
    expect(mockGetOrSetWithTimeout).not.toHaveBeenCalled();
    (config as { enableCreateIssuesFromPlan?: boolean }).enableCreateIssuesFromPlan = true;
  });

  it('returns github_issues_disabled when createGitHubIssuesFromPlan is false', async () => {
    (config as { createGitHubIssuesFromPlan?: boolean }).createGitHubIssuesFromPlan = false;
    mockGetProjectByWorkspace.mockResolvedValue({
      project: { id: 'proj-1', githubProjectNumber: 2, githubProjectOwner: 'owner' },
    });

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(out).toEqual({ created: 0, issueNumbers: [], reason: 'github_issues_disabled' });
    expect(mockCreateIssue).not.toHaveBeenCalled();
    expect(mockCreateIssueAndAddToBacklog).not.toHaveBeenCalled();
    (config as { createGitHubIssuesFromPlan?: boolean }).createGitHubIssuesFromPlan = true;
  });

  it('skips creating issue when one exists with same title and parent link (idempotency)', async () => {
    mockListIssuesWithParentLink.mockResolvedValue([
      { number: 501, title: 'Step 1' },
      { number: 502, title: 'Step 2' },
    ]);

    const out = await createIssuesFromPlanActivity(baseInput);

    expect(mockCreateIssue).not.toHaveBeenCalled();
    expect(out.created).toBe(0);
    expect(out.issueNumbers).toEqual([501, 502]);
    expect(mockListIssuesWithParentLink).toHaveBeenCalledWith('owner/repo', 90);
  });
});
