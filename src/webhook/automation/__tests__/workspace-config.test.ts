/**
 * Unit tests for per-workspace automation config (Issue #88)
 * Missing/malformed config → default to disabled; parse safely.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as path from 'path';
import { promises as fs } from 'fs';
import os from 'os';
import {
  getWorkspaceAutomationConfig,
  getWorkspaceVerifyConfig,
  readWorkspaceConfigFile,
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

  it('should parse PR review and security automation keys', () => {
    const config = parseAutomationConfigFromObject({
      automations: {
        autoReviewOnPR: true,
        autoReReviewOnPush: true,
        reviewCooldownMs: 60000,
        autoFixOnReviewChanges: true,
        preReviewTools: { eslint: true, semgrep: true },
        securityScanOnPR: true,
        dependencyAuditOnPR: true,
        autoRemediateSecurity: 'pr_comment',
      },
    });
    expect(config.autoReviewOnPR).toBe(true);
    expect(config.autoReReviewOnPush).toBe(true);
    expect(config.reviewCooldownMs).toBe(60000);
    expect(config.autoFixOnReviewChanges).toBe(true);
    expect(config.preReviewTools).toEqual({ eslint: true, semgrep: true });
    expect(config.securityScanOnPR).toBe(true);
    expect(config.dependencyAuditOnPR).toBe(true);
    expect(config.autoRemediateSecurity).toBe('pr_comment');
  });

  it('should use default reviewCooldownMs when invalid', () => {
    const config = parseAutomationConfigFromObject({
      automations: { reviewCooldownMs: -1 },
    });
    expect(config.reviewCooldownMs).toBe(300_000);
  });

  it('should parse Phase 1–3 automation keys', () => {
    const config = parseAutomationConfigFromObject({
      automations: {
        autoPlanOnIssueOpen: true,
        autoPlanOnLabel: ['plan:ready', 'ready-to-plan'],
        autoReviewOnReadyForReview: true,
        autoFixOnCIFailure: true,
        autoDiscoverFromDiscussion: true,
      },
    });
    expect(config.autoPlanOnIssueOpen).toBe(true);
    expect(config.autoPlanOnLabel).toEqual(['plan:ready', 'ready-to-plan']);
    expect(config.autoReviewOnReadyForReview).toBe(true);
    expect(config.autoFixOnCIFailure).toBe(true);
    expect(config.autoDiscoverFromDiscussion).toBe(true);
  });

  it('should normalize and filter autoPlanOnLabel array', () => {
    const config = parseAutomationConfigFromObject({
      automations: {
        autoPlanOnLabel: ['  Plan:Ready  ', 'x', '', 1, null],
      },
    });
    expect(config.autoPlanOnLabel).toEqual(['plan:ready', 'x']);
  });

  it('should default new keys to false or undefined', () => {
    const config = parseAutomationConfigFromObject({});
    expect(config.autoPlanOnIssueOpen).toBe(false);
    expect(config.autoPlanOnLabel).toBeUndefined();
    expect(config.autoReviewOnReadyForReview).toBe(false);
    expect(config.autoFixOnCIFailure).toBe(false);
    expect(config.autoDiscoverFromDiscussion).toBe(false);
  });
});

describe('getWorkspaceVerifyConfig', () => {
  beforeEach(() => {
    vi.mocked(projectService.getProjectByWorkspace).mockReset();
  });

  it('should return undefined when workspacePath is undefined', async () => {
    const result = await getWorkspaceVerifyConfig(undefined);
    expect(result).toBeUndefined();
  });

  it('should return undefined when workspacePath is empty string', async () => {
    const result = await getWorkspaceVerifyConfig('');
    expect(result).toBeUndefined();
  });

  it('should return verify config from DB when file is missing', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        config: JSON.stringify({
          verify: { script: 'pnpm run ci', agentPrompt: 'Custom prompt' },
        }),
      } as any,
      agents: [],
    });

    const result = await getWorkspaceVerifyConfig('/workspaces/my-workspace');

    expect(result).toBeDefined();
    expect(result?.script).toBe('pnpm run ci');
    expect(result?.agentPrompt).toBe('Custom prompt');
  });

  it('should return undefined when DB project has no verify key', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: JSON.stringify({ automations: {} }) } as any,
      agents: [],
    });

    const result = await getWorkspaceVerifyConfig('/workspaces/my-workspace');

    expect(result).toBeUndefined();
  });
});

describe('readWorkspaceConfigFile', () => {
  it('should return null when file does not exist', async () => {
    const result = await readWorkspaceConfigFile('/nonexistent-path-' + Date.now());
    expect(result).toBeNull();
  });

  it('should return verify config when .opencode/project.json exists with verify', async () => {
    const tmpDir = path.join(os.tmpdir(), 'workspace-config-test-' + Date.now());
    const opencodeDir = path.join(tmpDir, '.opencode');
    await fs.mkdir(opencodeDir, { recursive: true });
    await fs.writeFile(
      path.join(opencodeDir, 'project.json'),
      JSON.stringify({
        automations: {},
        verify: { script: './scripts/verify.sh', agentPrompt: 'Run verify.' },
      }),
      'utf-8'
    );
    try {
      const result = await readWorkspaceConfigFile(tmpDir);
      expect(result).not.toBeNull();
      expect(result?.verify).toBeDefined();
      expect(result?.verify?.script).toBe('./scripts/verify.sh');
      expect(result?.verify?.agentPrompt).toBe('Run verify.');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
