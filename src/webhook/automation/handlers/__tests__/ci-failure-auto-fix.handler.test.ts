/**
 * Tests for CI failure auto-fix handler (workflow_run and check_suite).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  handleWorkflowRunCIFailureAutoFix,
  handleCheckSuiteCIFailureAutoFix,
} from '../ci-failure-auto-fix.handler.js';
import { getWorkspaceAutomationConfig } from '../../workspace-config.js';
import { projectService } from '../../../../services/project.service.js';
import { getPRNumberByHeadBranch } from '../../../../services/github/pr-lookup.js';

vi.mock('../../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

vi.mock('../../../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

vi.mock('../../../../services/github/pr-lookup.js', () => ({
  getPRNumberByHeadBranch: vi.fn(),
}));

vi.mock('../../../../temporal/start-workflow.js', () => ({
  startTemporalWorkflowIfNotRunning: vi.fn(),
  workflowIdDeterministic: vi.fn((_p: string, _r: string, pr: number) => `build-and-fix-${pr}`),
}));

describe('handleWorkflowRunCIFailureAutoFix', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
    vi.mocked(getPRNumberByHeadBranch).mockReset();
    vi.clearAllMocks();
  });

  it('does nothing when action is not completed', async () => {
    await handleWorkflowRunCIFailureAutoFix({
      action: 'requested',
      repository: { full_name: 'owner/repo' },
      workflow_run: { conclusion: 'failure', name: 'CI', head_branch: 'feat/x' },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does nothing when conclusion is not failure', async () => {
    await handleWorkflowRunCIFailureAutoFix({
      action: 'completed',
      repository: { full_name: 'owner/repo' },
      workflow_run: { conclusion: 'success', name: 'CI', head_branch: 'feat/x' },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does nothing when workflow name does not look like code problem', async () => {
    await handleWorkflowRunCIFailureAutoFix({
      action: 'completed',
      repository: { full_name: 'owner/repo' },
      workflow_run: { conclusion: 'failure', name: 'Deploy to prod', head_branch: 'feat/x' },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does nothing when head_branch is missing', async () => {
    await handleWorkflowRunCIFailureAutoFix({
      action: 'completed',
      repository: { full_name: 'owner/repo' },
      workflow_run: { conclusion: 'failure', name: 'CI', head_branch: undefined },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does nothing when workspace cannot be resolved', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);
    await handleWorkflowRunCIFailureAutoFix(
      {
        action: 'completed',
        repository: { full_name: 'owner/repo' },
        workflow_run: { conclusion: 'failure', name: 'CI', head_branch: 'feat/foo' },
      },
      undefined
    );
    const configCalls = vi.mocked(getWorkspaceAutomationConfig).mock.calls.length;
    expect(configCalls).toBe(0);
  });

  it('does nothing when autoFixOnCIFailure is disabled', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: { workspacePath: '/ws' },
      agents: [],
    } as any);
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoFixOnCIFailure: false } as any);
    vi.mocked(getPRNumberByHeadBranch).mockResolvedValue(10);

    await handleWorkflowRunCIFailureAutoFix(
      {
        action: 'completed',
        repository: { full_name: 'owner/repo' },
        workflow_run: { conclusion: 'failure', name: 'CI', head_branch: 'feat/foo' },
      },
      undefined
    );

    expect(getPRNumberByHeadBranch).not.toHaveBeenCalled();
  });

  it('does nothing when no PR found for head branch', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: { workspacePath: '/ws' },
      agents: [],
    } as any);
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoFixOnCIFailure: true } as any);
    vi.mocked(getPRNumberByHeadBranch).mockResolvedValue(null);

    await handleWorkflowRunCIFailureAutoFix(
      {
        action: 'completed',
        repository: { full_name: 'owner/repo' },
        workflow_run: { conclusion: 'failure', name: 'CI', head_branch: 'feat/foo' },
      },
      '/ws'
    );

    expect(getPRNumberByHeadBranch).toHaveBeenCalledWith('owner/repo', 'feat/foo');
    const { startTemporalWorkflowIfNotRunning } = await import('../../../../temporal/start-workflow.js');
    expect(startTemporalWorkflowIfNotRunning).not.toHaveBeenCalled();
  });

  it('starts build-and-fix workflow when all conditions met', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoFixOnCIFailure: true } as any);
    vi.mocked(getPRNumberByHeadBranch).mockResolvedValue(7);
    const { startTemporalWorkflowIfNotRunning } = await import('../../../../temporal/start-workflow.js');
    vi.mocked(startTemporalWorkflowIfNotRunning).mockResolvedValue('started');

    await handleWorkflowRunCIFailureAutoFix(
      {
        action: 'completed',
        repository: { full_name: 'owner/repo' },
        workflow_run: { conclusion: 'failure', name: 'CI', head_branch: 'feat/bar' },
      },
      '/workspace'
    );

    expect(getPRNumberByHeadBranch).toHaveBeenCalledWith('owner/repo', 'feat/bar');
    expect(startTemporalWorkflowIfNotRunning).toHaveBeenCalledWith(
      expect.objectContaining({
        workflow: expect.anything(),
        workflowId: expect.stringContaining('7'),
        args: [{ repo: 'owner/repo', issueNum: 7, workspacePath: '/workspace', isPR: true }],
      })
    );
  });
});

describe('handleCheckSuiteCIFailureAutoFix', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
    vi.mocked(getPRNumberByHeadBranch).mockReset();
    vi.clearAllMocks();
  });

  it('does nothing when conclusion is not failure', async () => {
    await handleCheckSuiteCIFailureAutoFix({
      action: 'completed',
      repository: { full_name: 'owner/repo' },
      check_suite: { conclusion: 'success', head_branch: 'feat/x', app: { name: 'GitHub Actions' } },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('does nothing when app name does not look like code problem and app name empty', async () => {
    await handleCheckSuiteCIFailureAutoFix({
      action: 'completed',
      repository: { full_name: 'owner/repo' },
      check_suite: { conclusion: 'failure', head_branch: 'feat/x', app: { name: '' } },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('starts build-and-fix when check_suite fails and app is GitHub Actions', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoFixOnCIFailure: true } as any);
    vi.mocked(getPRNumberByHeadBranch).mockResolvedValue(8);
    const { startTemporalWorkflowIfNotRunning } = await import('../../../../temporal/start-workflow.js');
    vi.mocked(startTemporalWorkflowIfNotRunning).mockResolvedValue('started');

    await handleCheckSuiteCIFailureAutoFix(
      {
        action: 'completed',
        repository: { full_name: 'owner/repo' },
        check_suite: {
          conclusion: 'failure',
          head_branch: 'feat/baz',
          app: { name: 'GitHub Actions' },
        },
      },
      '/ws'
    );

    expect(getPRNumberByHeadBranch).toHaveBeenCalledWith('owner/repo', 'feat/baz');
    expect(startTemporalWorkflowIfNotRunning).toHaveBeenCalled();
  });
});
