/**
 * Tests for issue automation: maybeStartAutoPlanning, isAutoPlanLabel.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { maybeStartAutoPlanning, isAutoPlanLabel } from '../issue-automation.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { config } from '../../../config/index.js';

vi.mock('../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

vi.mock('../../../config/index.js', () => ({
  config: { enableCreateIssuesFromPlan: false },
}));

vi.mock('../../../container.js', () => ({
  container: {
    projectService: {
      getProjectByWorkspace: vi.fn(),
    },
    taskService: {
      getTasksByProject: vi.fn(),
      createTask: vi.fn(),
    },
    github: {
      postComment: vi.fn(),
    },
  },
}));

vi.mock('../../../temporal/start-workflow.js', () => ({
  startTemporalWorkflow: vi.fn(),
  workflowId: vi.fn((_prefix: string, issueNum: number) => `plan-${issueNum}-123`),
}));

describe('isAutoPlanLabel', () => {
  it('returns true when label is in autoPlanOnLabel list', () => {
    expect(isAutoPlanLabel('plan:ready', { autoPlanOnLabel: ['plan:ready', 'x'] })).toBe(true);
    expect(isAutoPlanLabel('PLAN:READY', { autoPlanOnLabel: ['plan:ready'] })).toBe(true);
  });

  it('returns false when label is not in list', () => {
    expect(isAutoPlanLabel('ready', { autoPlanOnLabel: ['plan:ready'] })).toBe(false);
    expect(isAutoPlanLabel('other', { autoPlanOnLabel: ['plan:ready'] })).toBe(false);
  });

  it('returns false when autoPlanOnLabel is empty or undefined', () => {
    expect(isAutoPlanLabel('plan:ready', {})).toBe(false);
    expect(isAutoPlanLabel('plan:ready', { autoPlanOnLabel: undefined })).toBe(false);
    expect(isAutoPlanLabel('plan:ready', { autoPlanOnLabel: [] })).toBe(false);
  });
});

describe('maybeStartAutoPlanning', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.clearAllMocks();
  });

  it('returns false when workspacePath is empty', async () => {
    const result = await maybeStartAutoPlanning('owner/repo', 1, { title: 'Fix bug', body: '' }, '');
    expect(result).toBe(false);
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('returns false when workspacePath is undefined', async () => {
    const result = await maybeStartAutoPlanning('owner/repo', 1, { title: 'Fix bug', body: '' }, undefined);
    expect(result).toBe(false);
  });

  it('returns false when autoPlanOnIssueOpen is disabled', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoPlanOnIssueOpen: false,
    } as any);
    const result = await maybeStartAutoPlanning('owner/repo', 1, { title: 'Fix', body: '' }, '/ws');
    expect(result).toBe(false);
  });

  it('returns false when project not found for workspace', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoPlanOnIssueOpen: true,
    } as any);
    const { container } = await import('../../../container.js');
    vi.mocked(container.projectService.getProjectByWorkspace).mockResolvedValue(null);
    const result = await maybeStartAutoPlanning('owner/repo', 1, { title: 'Fix', body: '' }, '/ws');
    expect(result).toBe(false);
  });

  it('starts planning workflow when enabled and project exists', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoPlanOnIssueOpen: true,
    } as any);
    const { container } = await import('../../../container.js');
    const { startTemporalWorkflow } = await import('../../../temporal/start-workflow.js');
    const repo = 'owner/repo';
    const issueNum = 98765;
    vi.mocked(container.projectService.getProjectByWorkspace).mockResolvedValue({
      project: { id: 'proj-1', workspacePath: '/ws' },
      agents: [],
    } as any);
    vi.mocked(container.taskService.getTasksByProject).mockResolvedValue([]);
    vi.mocked(container.taskService.createTask).mockResolvedValue({
      id: 'task-1',
      githubIssueNumber: issueNum,
      title: 'Fix',
      description: '',
    } as any);
    vi.mocked(startTemporalWorkflow).mockResolvedValue(undefined);

    const result = await maybeStartAutoPlanning(repo, issueNum, { title: 'Fix bug', body: 'Desc' }, '/ws');

    expect(result).toBe(true);
    expect(startTemporalWorkflow).toHaveBeenCalled();
    expect(container.github.postComment).toHaveBeenCalledWith(
      repo,
      issueNum,
      expect.stringContaining('Auto-planning started')
    );
  });
});
