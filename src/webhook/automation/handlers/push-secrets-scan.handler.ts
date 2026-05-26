/**
 * Push event → secrets scan (when secretsScanOnPush is enabled).
 * Resolves workspace from repo when workspacePath not provided (global webhook).
 */

import type { PushEvent } from '@octokit/webhooks-types';
import { logger } from '../../../utils/logger.js';
import { projectService } from '../../../services/project.service.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { startTemporalWorkflowIfNotRunning, workflowIdDeterministic } from '../../../temporal/start-workflow.js';
import { secretsScanOnPushWorkflow } from '../../../temporal/workflows/security-scan.workflow.js';

function getRepoFromPayload(payload: unknown): string | null {
  const p = payload as { repository?: { full_name?: string }; ref?: string; after?: string };
  return p.repository?.full_name ?? null;
}

/**
 * Handle push event: when secretsScanOnPush is true for the workspace, start secrets scan workflow.
 * workspacePath: set for workspace-scoped webhook; for global webhook resolve via projectService.getProjectByGithubRepo(repo).
 */
export async function handlePushForSecretsScan(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const repo = getRepoFromPayload(payload);
  if (!repo) return;

  let path = workspacePath;
  if (!path) {
    const project = await projectService.getProjectByGithubRepo(repo);
    path = project?.project.workspacePath;
  }
  if (!path) return;

  const config = await getWorkspaceAutomationConfig(path);
  if (!config.secretsScanOnPush) return;

  const p = payload as PushEvent;
  const ref = (p.ref || 'refs/heads/main').replace(/^refs\/heads\//, '');
  const shortSha = (p.after || '').slice(0, 7) || 'head';
  const repoSlug = repo.replace(/\//g, '-');
  const workflowId = workflowIdDeterministic('secrets-push', repoSlug, ref, shortSha);

  try {
    const result = await startTemporalWorkflowIfNotRunning({
      workflow: secretsScanOnPushWorkflow,
      workflowId,
      args: [{ workspacePath: path, repoSlug }],
    });
    if (result === 'already_running') {
      logger.info('Secrets scan on push skipped (workflow already running)', { repo, ref, workflowId });
    } else {
      logger.info('Secrets scan on push started', { repo, ref, workflowId });
    }
  } catch (err) {
    logger.error('Secrets scan on push start failed', {
      repo,
      ref,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
