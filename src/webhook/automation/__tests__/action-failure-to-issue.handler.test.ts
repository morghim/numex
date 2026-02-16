/// <reference path="../../../vitest.d.ts" />
/**
 * Unit tests for action-failure-to-issue handler (Issue #88)
 * Verifies create vs skip under different config, payload, and dedup.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  handleWorkflowRunCompleted,
  handleCheckSuiteCompleted,
} from '../handlers/action-failure-to-issue.handler.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { projectService } from '../../../services/project.service.js';

const mockCreateIssue = vi.fn();

vi.mock('../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

vi.mock('../../../container.js', () => ({
  container: {
    github: {
      createIssue: (repo: string, title: string, body: string) => mockCreateIssue(repo, title, body),
    },
  },
}));

describe('action-failure-to-issue handler', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
    mockCreateIssue.mockReset();
  });

  const workflowRunPayload = {
    action: 'completed',
    repository: { full_name: 'owner/repo' },
    workflow_run: {
      conclusion: 'failure',
      name: 'CI',
      path: '.github/workflows/ci.yml',
      id: 12345,
      run_number: 1,
      head_branch: 'main',
      head_sha: 'abc',
      html_url: 'https://github.com/owner/repo/actions/runs/12345',
      url: 'https://api.github.com/owner/repo/actions/runs/12345',
    },
  };

  const checkSuitePayload = {
    action: 'completed',
    repository: { full_name: 'owner/repo' },
    check_suite: {
      conclusion: 'failure',
      id: 67890,
      head_branch: 'main',
      head_sha: 'abc',
      url: 'https://api.github.com/owner/repo/check-suites/67890',
      app: { name: 'GitHub Actions' },
    },
  };

  describe('handleWorkflowRunCompleted', () => {
    it('should create issue when config enabled and workflow is code-problem', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      mockCreateIssue.mockResolvedValue(1);

      await handleWorkflowRunCompleted(workflowRunPayload, '/workspace/path');

      expect(getWorkspaceAutomationConfig).toHaveBeenCalledWith('/workspace/path');
      expect(mockCreateIssue).toHaveBeenCalledTimes(1);
      expect(mockCreateIssue).toHaveBeenCalledWith(
        'owner/repo',
        '[CI] Fix failing workflow: CI',
        expect.stringContaining('Workflow run failed')
      );
    });

    it('should not create issue when config disabled', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: false });

      await handleWorkflowRunCompleted(workflowRunPayload, '/workspace/path');

      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should not create issue when workflow is not code-problem (e.g. Deploy)', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      const deployPayload = {
        ...workflowRunPayload,
        workflow_run: {
          ...workflowRunPayload.workflow_run,
          name: 'Deploy to staging',
          path: '.github/workflows/deploy.yml',
          id: 99999,
        },
      };

      await handleWorkflowRunCompleted(deployPayload, '/workspace/path');

      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should do nothing when action is not completed', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      await handleWorkflowRunCompleted(
        { ...workflowRunPayload, action: 'in_progress' },
        '/workspace/path'
      );
      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should do nothing when conclusion is not failure', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      await handleWorkflowRunCompleted(
        {
          ...workflowRunPayload,
          workflow_run: { ...workflowRunPayload.workflow_run, conclusion: 'success' },
        },
        '/workspace/path'
      );
      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should do nothing when repository full_name is missing', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      await handleWorkflowRunCompleted(
        { ...workflowRunPayload, repository: {} as any },
        '/workspace/path'
      );
      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should skip duplicate run (second call with same run id does not create issue)', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      mockCreateIssue.mockResolvedValue(1);
      const uniquePayload = {
        ...workflowRunPayload,
        workflow_run: { ...workflowRunPayload.workflow_run, id: 88888 },
      };

      await handleWorkflowRunCompleted(uniquePayload, '/workspace/path');
      expect(mockCreateIssue).toHaveBeenCalledTimes(1);

      await handleWorkflowRunCompleted(uniquePayload, '/workspace/path');
      expect(mockCreateIssue).toHaveBeenCalledTimes(1);
    });
  });

  describe('handleCheckSuiteCompleted', () => {
    it('should create issue when config enabled and app name is code-problem', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });

      await handleCheckSuiteCompleted(checkSuitePayload, '/workspace/path');

      expect(getWorkspaceAutomationConfig).toHaveBeenCalledWith('/workspace/path');
      expect(mockCreateIssue).toHaveBeenCalledTimes(1);
      expect(mockCreateIssue).toHaveBeenCalledWith(
        'owner/repo',
        '[CI] Fix failing checks: GitHub Actions',
        expect.stringContaining('Check suite failed')
      );
    });

    it('should not create issue when config disabled', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: false });

      await handleCheckSuiteCompleted(checkSuitePayload, '/workspace/path');

      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should not create issue when app name is empty and not code-problem', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      const payload = {
        ...checkSuitePayload,
        check_suite: {
          ...checkSuitePayload.check_suite,
          app: { name: '' },
          id: 11111,
        },
      };

      await handleCheckSuiteCompleted(payload, '/workspace/path');

      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should do nothing when action is not completed', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      await handleCheckSuiteCompleted(
        { ...checkSuitePayload, action: 'requested' },
        '/workspace/path'
      );
      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should do nothing when conclusion is not failure', async () => {
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });
      await handleCheckSuiteCompleted(
        {
          ...checkSuitePayload,
          check_suite: { ...checkSuitePayload.check_suite, conclusion: 'success' },
        },
        '/workspace/path'
      );
      expect(mockCreateIssue).not.toHaveBeenCalled();
    });

    it('should resolve config via getProjectByGithubRepo when workspacePath not provided', async () => {
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
        project: { workspacePath: '/resolved/workspace' } as any,
        agents: [],
      });
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ actionFailureToIssue: true });

      await handleCheckSuiteCompleted(checkSuitePayload);

      expect(projectService.getProjectByGithubRepo).toHaveBeenCalledWith('owner/repo');
      expect(getWorkspaceAutomationConfig).toHaveBeenCalledWith('/resolved/workspace');
      expect(mockCreateIssue).toHaveBeenCalledTimes(1);
    });
  });
});
