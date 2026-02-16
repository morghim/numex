/// <reference path="../../../vitest.d.ts" />
/**
 * Unit tests for per-workspace automation config (Issue #88)
 * Missing/malformed config → default to disabled; parse safely.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getWorkspaceAutomationConfig,
  parseAutomationConfigFromObject,
} from '../workspace-config.js';
import { projectService } from '../../../services/project.service.js';

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

describe('getWorkspaceAutomationConfig', () => {
  beforeEach(() => {
    vi.mocked(projectService.getProjectByWorkspace).mockReset();
  });

  it('should return defaults when workspacePath is undefined', async () => {
    const config = await getWorkspaceAutomationConfig(undefined);
    expect(config.actionFailureToIssue).toBe(false);
    expect(projectService.getProjectByWorkspace).not.toHaveBeenCalled();
  });

  it('should return defaults when workspacePath is empty string', async () => {
    const config = await getWorkspaceAutomationConfig('');
    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return defaults when project not found', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return defaults when project has no config', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: null } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return defaults when config is invalid JSON', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: 'not valid json {' } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return actionFailureToIssue true when set in automations', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        config: JSON.stringify({ automations: { actionFailureToIssue: true } }),
      } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(true);
  });

  it('should return actionFailureToIssue false when automations missing', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: JSON.stringify({}) } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return defaults when config is empty string', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: '' } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return actionFailureToIssue false when value is string "true" (strict boolean only)', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        config: JSON.stringify({ automations: { actionFailureToIssue: 'true' } }),
      } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return actionFailureToIssue false when value is number 1', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        config: JSON.stringify({ automations: { actionFailureToIssue: 1 } }),
      } as any,
      agents: [],
    });

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });

  it('should return defaults when getProjectByWorkspace throws', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockRejectedValue(new Error('DB error'));

    const config = await getWorkspaceAutomationConfig('/workspaces/my-workspace');

    expect(config.actionFailureToIssue).toBe(false);
  });
});

describe('parseAutomationConfigFromObject', () => {
  it('should return actionFailureToIssue true when set', () => {
    const config = parseAutomationConfigFromObject({
      automations: { actionFailureToIssue: true },
    });
    expect(config.actionFailureToIssue).toBe(true);
  });

  it('should return defaults for null or non-object', () => {
    expect(parseAutomationConfigFromObject(null).actionFailureToIssue).toBe(false);
    expect(parseAutomationConfigFromObject(42).actionFailureToIssue).toBe(false);
  });

  it('should return defaults when automations missing', () => {
    const config = parseAutomationConfigFromObject({});
    expect(config.actionFailureToIssue).toBe(false);
  });
});
