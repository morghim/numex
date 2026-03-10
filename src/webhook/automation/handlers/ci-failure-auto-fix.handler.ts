/**
 * CI failure → auto-fix handler (Phase 2).
 * When workflow_run or check_suite fails and the branch is a PR head, optionally start build-and-fix workflow.
 */

import type { WorkflowRunCompletedEvent, CheckSuiteCompletedEvent } from '@octokit/webhooks-types';
import { logger } from '../../../utils/logger.js';
import { projectService } from '../../../services/project.service.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { getPRNumberByHeadBranch } from '../../../services/github/pr-lookup.js';
import { startTemporalWorkflowIfNotRunning, workflowIdDeterministic } from '../../../temporal/start-workflow.js';
import { buildAndFixWorkflow } from '../../../temporal/workflows/build-and-fix.workflow.js';

const CODE_PROBLEM_INDICATORS = ['test', 'build', 'ci', 'lint', 'check'];

function looksLikeCodeProblem(nameOrPath: string): boolean {
  const lower = (nameOrPath || '').toLowerCase();
  return CODE_PROBLEM_INDICATORS.some((ind) => lower.includes(ind));
}

function getRepoFromPayload(payload: { repository?: { full_name?: string } }): string | null {
  return payload.repository?.full_name ?? null;
}

async function resolveWorkspacePath(repo: string, workspacePath?: string): Promise<string | undefined> {
  if (workspacePath?.trim()) return workspacePath;
  const project = await projectService.getProjectByGithubRepo(repo);
  return project?.project.workspacePath ?? undefined;
}

/**
 * On workflow_run completed failure, if branch is a PR head and autoFixOnCIFailure is enabled, start build-and-fix.
 */
export async function handleWorkflowRunCIFailureAutoFix(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as WorkflowRunCompletedEvent;
  if (pl.action !== 'completed' || pl.workflow_run?.conclusion !== 'failure') return;

  const repo = getRepoFromPayload(pl);
  if (!repo) return;

  const workflowName = pl.workflow_run?.name ?? pl.workflow?.name ?? '';
  const workflowPath = pl.workflow_run?.path ?? '';
  if (!looksLikeCodeProblem(workflowName) && !looksLikeCodeProblem(workflowPath)) return;

  const headBranch = pl.workflow_run?.head_branch ?? null;
  if (!headBranch) return;

  const resolvedWorkspace = await resolveWorkspacePath(repo, workspacePath);
  if (!resolvedWorkspace) return;

  const config = await getWorkspaceAutomationConfig(resolvedWorkspace);
  if (!config.autoFixOnCIFailure) return;

  const prNumber = await getPRNumberByHeadBranch(repo, headBranch);
  if (prNumber == null) return;

  const workflowId = workflowIdDeterministic('build-and-fix', repo.replace(/\//g, '-'), prNumber);
  try {
    const result = await startTemporalWorkflowIfNotRunning({
      workflow: buildAndFixWorkflow,
      workflowId,
      args: [{
        repo,
        issueNum: prNumber,
        workspacePath: resolvedWorkspace,
        isPR: true,
      }],
    });
    if (result === 'already_running') {
      logger.info('CI failure auto-fix skipped (workflow already running)', { repo, prNumber });
    } else {
      logger.info('CI failure auto-fix started', { repo, prNumber, workflowId });
    }
  } catch (err) {
    logger.error('CI failure auto-fix start failed', {
      repo,
      prNumber,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * On check_suite completed failure, if branch is a PR head and autoFixOnCIFailure is enabled, start build-and-fix.
 */
export async function handleCheckSuiteCIFailureAutoFix(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as CheckSuiteCompletedEvent;
  if (pl.action !== 'completed' || pl.check_suite?.conclusion !== 'failure') return;

  const repo = getRepoFromPayload(pl);
  if (!repo) return;

  const appName = pl.check_suite?.app?.name ?? '';
  if (!looksLikeCodeProblem(appName) && !appName) return;

  const headBranch = pl.check_suite?.head_branch ?? null;
  if (!headBranch) return;

  const resolvedWorkspace = await resolveWorkspacePath(repo, workspacePath);
  if (!resolvedWorkspace) return;

  const config = await getWorkspaceAutomationConfig(resolvedWorkspace);
  if (!config.autoFixOnCIFailure) return;

  const prNumber = await getPRNumberByHeadBranch(repo, headBranch);
  if (prNumber == null) return;

  const workflowId = workflowIdDeterministic('build-and-fix', repo.replace(/\//g, '-'), prNumber);
  try {
    const result = await startTemporalWorkflowIfNotRunning({
      workflow: buildAndFixWorkflow,
      workflowId,
      args: [{
        repo,
        issueNum: prNumber,
        workspacePath: resolvedWorkspace,
        isPR: true,
      }],
    });
    if (result === 'already_running') {
      logger.info('CI failure auto-fix skipped (workflow already running)', { repo, prNumber });
    } else {
      logger.info('CI failure auto-fix started', { repo, prNumber, workflowId });
    }
  } catch (err) {
    logger.error('CI failure auto-fix start failed', {
      repo,
      prNumber,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
