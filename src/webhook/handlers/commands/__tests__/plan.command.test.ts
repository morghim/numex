/**
 * Unit tests for /plan command handler
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockPostComment: vi.fn().mockResolvedValue(undefined),
  mockMarkDone: vi.fn().mockResolvedValue(undefined),
  mockGetProjectByWorkspace: vi.fn(),
  mockGetTasksByProject: vi.fn(),
  mockCreateTask: vi.fn(),
  mockStartTemporalWorkflow: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../../container.js', () => ({
  container: {
    github: {
      postComment: mocks.mockPostComment,
      addIssueLabel: vi.fn().mockResolvedValue(undefined),
    },
    commandRunService: { markDone: mocks.mockMarkDone },
    taskService: {
      getTasksByProject: (...args: unknown[]) => mocks.mockGetTasksByProject(...args),
      createTask: (...args: unknown[]) => mocks.mockCreateTask(...args),
    },
    projectService: {
      getProjectByWorkspace: (...args: unknown[]) => mocks.mockGetProjectByWorkspace(...args),
    },
  },
}));

vi.mock('../../../../config/index.js', () => ({
  config: {
    enableCreateIssuesFromPlan: false,
    proceedToPlanLabel: null,
  },
}));

vi.mock('../../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn() },
}));

vi.mock('../../utils/activity-wrappers.js', () => ({
  getIssueDetailsForPrompt: vi.fn().mockResolvedValue({
    title: 'Issue title',
    body: 'Issue body',
    url: 'https://github.com/owner/repo/issues/42',
  }),
  getPRDetailsForPrompt: vi.fn().mockResolvedValue({
    title: 'PR title',
    body: 'PR body',
    url: 'https://github.com/owner/repo/pull/42',
  }),
  getPRFilesSummary: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../../../temporal/start-workflow.js', () => ({
  startTemporalWorkflow: (...args: unknown[]) => mocks.mockStartTemporalWorkflow(...args),
  workflowId: (_prefix: string, issueNum: number) => `plan-${issueNum}-id`,
}));

vi.mock('../../../../temporal/workflows/planning.workflow.js', () => ({
  planningWorkflow: {},
}));

import { handlePlanCommand } from '../plan.command.js';

describe('handlePlanCommand', () => {
  const baseCtx = {
    repo: 'owner/repo',
    issueNum: 42,
    workspacePath: '/workspace',
    isPR: false,
    commandKey: 'owner/repo:issue:42:/plan',
    comment: { body: '/plan' },
    issue: { number: 42, title: 'Issue', body: 'Body' },
    command: '/plan',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mockPostComment.mockResolvedValue(undefined);
    mocks.mockMarkDone.mockResolvedValue(undefined);
    mocks.mockStartTemporalWorkflow.mockResolvedValue(undefined);
  });

  it('when project not found, posts comment and marks done skipped', async () => {
    mocks.mockGetProjectByWorkspace.mockResolvedValue(null);

    await handlePlanCommand(baseCtx);

    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Project not found')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'plan',
          skipped: true,
          reason: 'project_not_found',
        }),
      })
    );
    expect(mocks.mockStartTemporalWorkflow).not.toHaveBeenCalled();
  });

  it('when project exists, starts planning workflow and posts comment', async () => {
    const project = {
      project: { id: 'proj-1', name: 'Test', workspacePath: '/workspace', githubRepo: 'owner/repo' },
      agents: [],
    };
    const existingTask = { id: 'task-1', githubIssueNumber: 42 };
    mocks.mockGetProjectByWorkspace.mockResolvedValue(project);
    mocks.mockGetTasksByProject.mockResolvedValue([existingTask]);

    await handlePlanCommand(baseCtx);

    expect(mocks.mockStartTemporalWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        workflowId: expect.stringMatching(/plan-42-/),
        args: [
          expect.objectContaining({
            workspacePath: '/workspace',
            taskId: 'task-1',
            githubIssueNumber: 42,
            projectId: 'proj-1',
          }),
        ],
      })
    );
    expect(mocks.mockPostComment).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.stringContaining('Planning started')
    );
    expect(mocks.mockMarkDone).toHaveBeenCalledWith(
      '/workspace',
      baseCtx.commandKey,
      expect.objectContaining({
        json: expect.objectContaining({
          kind: 'plan',
          workflowId: expect.any(String),
          taskId: 'task-1',
        }),
      })
    );
  });

  it('creates task when none exists for the issue', async () => {
    const project = {
      project: { id: 'proj-1', name: 'Test', workspacePath: '/workspace', githubRepo: 'owner/repo' },
      agents: [],
    };
    const newTask = { id: 'task-new', githubIssueNumber: 42 };
    mocks.mockGetProjectByWorkspace.mockResolvedValue(project);
    mocks.mockGetTasksByProject.mockResolvedValue([]);
    mocks.mockCreateTask.mockResolvedValue(newTask);

    await handlePlanCommand(baseCtx);

    expect(mocks.mockCreateTask).toHaveBeenCalledWith(
      '/workspace',
      expect.objectContaining({
        projectId: 'proj-1',
        githubIssueNumber: 42,
        title: expect.any(String),
        state: 'BACKLOG',
      }),
      expect.any(Object)
    );
    expect(mocks.mockStartTemporalWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        args: [expect.objectContaining({ taskId: 'task-new' })],
      })
    );
  });
});
