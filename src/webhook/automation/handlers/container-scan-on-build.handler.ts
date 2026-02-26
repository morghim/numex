/**
 * When a workflow_run completes successfully and looks like a build that produced an image,
 * and containerScanOnBuild is enabled, start container scan workflow.
 */

import type { WorkflowRunCompletedEvent } from '@octokit/webhooks-types';
import { logger } from '../../../utils/logger.js';
import { projectService } from '../../../services/project.service.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { startTemporalWorkflow, workflowIdDeterministic } from '../../../temporal/start-workflow.js';
import { containerScanWorkflow } from '../../../temporal/workflows/container-scan.workflow.js';

const BUILD_INDICATORS = ['build', 'docker', 'image', 'push', 'container'];

function getRepoFromPayload(payload: { repository?: { full_name?: string }; workflow_run?: { head_sha?: string; id?: number } }): string | null {
  return payload.repository?.full_name ?? null;
}

function looksLikeBuildWorkflow(nameOrPath: string): boolean {
  const lower = (nameOrPath || '').toLowerCase();
  return BUILD_INDICATORS.some((ind) => lower.includes(ind));
}

async function resolveWorkspacePath(repo: string, workspacePath?: string): Promise<string | null> {
  if (workspacePath) return workspacePath;
  const project = await projectService.getProjectByGithubRepo(repo);
  return project?.project.workspacePath ?? null;
}

/**
 * Handle workflow_run completed with conclusion success: optionally start container scan.
 */
export async function handleContainerScanOnBuild(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as WorkflowRunCompletedEvent;
  if (pl.action !== 'completed' || pl.workflow_run?.conclusion !== 'success') {
    return;
  }

  const repo = getRepoFromPayload(pl);
  if (!repo) return;

  const path = await resolveWorkspacePath(repo, workspacePath);
  if (!path) return;

  const config = await getWorkspaceAutomationConfig(path);
  if (!config.containerScanOnBuild) return;

  const workflowName = pl.workflow_run?.name ?? pl.workflow?.name ?? '';
  const workflowPath = pl.workflow_run?.path ?? '';
  if (!looksLikeBuildWorkflow(workflowName) && !looksLikeBuildWorkflow(workflowPath)) {
    return;
  }

  const headSha = pl.workflow_run?.head_sha?.slice(0, 7) || pl.workflow_run?.head_sha || 'latest';
  const [owner, repoName] = repo.split('/');
  const imageRef = `ghcr.io/${owner?.toLowerCase()}/${(repoName || repo).toLowerCase()}:${headSha}`;
  const workflowId = workflowIdDeterministic('container-scan', repo.replace(/\//g, '-'), pl.workflow_run?.id ?? Date.now());

  try {
    await startTemporalWorkflow({
      workflow: containerScanWorkflow,
      workflowId,
      args: [{ imageRef }],
    });
    logger.info('Container scan on build started', { repo, imageRef, workflowId });
  } catch (err) {
    logger.error('Container scan on build start failed', {
      repo,
      imageRef,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
