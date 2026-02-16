/**
 * Action-failure → create issue handler (Issue #88)
 *
 * Contract: called with (payload: unknown, workspacePath?: string). Config is resolved inside
 * via getWorkspaceAutomationConfig(workspacePath) or getProjectByGithubRepo(repo) when
 * workspacePath is not provided. See AsyncPayloadHandler in types.ts and route-handlers.ts.
 *
 * When a GitHub Actions run or check_suite fails, optionally create an issue to fix it
 * when the failure looks like a code problem. Per-workspace enable via automation config.
 *
 * Code-problem heuristic (simple, documented):
 * - workflow_run: workflow name or path contains one of: 'test', 'build', 'ci', 'lint', 'check'.
 * - check_suite: we treat completed+failure as potentially code-related when app name suggests CI.
 * This avoids creating issues for non-code workflows (e.g. deploy, notify). Can be refined later.
 */

import type { WorkflowRunCompletedEvent, CheckSuiteCompletedEvent } from '@octokit/webhooks-types';
import { logger } from '../../../utils/logger.js';
import type { WorkspaceAutomationConfig } from '../types.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { projectService } from '../../../services/project.service.js';
import { container } from '../../../container.js';

/** Code-problem heuristic: workflow/app name or path (case-insensitive) contains one of these → treat as code-related. See docs/WEBHOOK_AUTOMATION.md#code-problem-heuristic. */
const CODE_PROBLEM_INDICATORS = ['test', 'build', 'ci', 'lint', 'check'];

/** Optional dedup: avoid creating multiple issues for the same run/suite (bounded in-memory cache). */
const MAX_DEDUP_ENTRIES = 500;
const recentCreatedKeys = new Set<string>();

function dedupKey(type: 'workflow_run' | 'check_suite', repo: string, id: number): string {
  return `${type}:${repo}:${id}`;
}

function shouldSkipDedup(key: string): boolean {
  if (recentCreatedKeys.has(key)) return true;
  if (recentCreatedKeys.size >= MAX_DEDUP_ENTRIES) {
    recentCreatedKeys.clear();
  }
  return false;
}

function markCreated(key: string): void {
  recentCreatedKeys.add(key);
}

function looksLikeCodeProblem(nameOrPath: string): boolean {
  const lower = (nameOrPath || '').toLowerCase();
  return CODE_PROBLEM_INDICATORS.some((ind) => lower.includes(ind));
}

function getRepoFromPayload(payload: { repository?: { full_name?: string } }): string | null {
  return payload.repository?.full_name ?? null;
}

const AUTO_ISSUE_FOOTER =
  `This issue was auto-created by the event-driven automation. Add label \`ready\` or \`agent:ready\` to start the agent.`;

function buildWorkflowRunIssueBody(
  workflowName: string,
  workflowPath: string,
  run: { run_number: number; id: number; head_branch?: string | null; head_sha?: string | null; html_url?: string | null; url?: string | null }
): string {
  return [
    `**Workflow run failed**`,
    ``,
    `- Workflow: ${workflowName || workflowPath || 'N/A'}`,
    `- Run: #${run.run_number} (ID: ${run.id})`,
    `- Branch: ${run.head_branch ?? 'N/A'}`,
    `- Commit: ${run.head_sha ?? 'N/A'}`,
    `- URL: ${run.html_url ?? run.url ?? 'N/A'}`,
    ``,
    AUTO_ISSUE_FOOTER,
  ].join('\n');
}

function buildCheckSuiteIssueBody(
  appName: string,
  suite: { id: number; head_branch?: string | null; head_sha?: string | null; url?: string | null }
): string {
  return [
    `**Check suite failed**`,
    ``,
    `- App: ${appName || 'N/A'}`,
    `- Suite ID: ${suite.id}`,
    `- Branch: ${suite.head_branch ?? 'N/A'}`,
    `- SHA: ${suite.head_sha ?? 'N/A'}`,
    `- URL: ${suite.url ?? 'N/A'}`,
    ``,
    AUTO_ISSUE_FOOTER,
  ].join('\n');
}

/**
 * Handle workflow_run completed with conclusion failure.
 * Uses @octokit/webhooks-types WorkflowRunCompletedEvent.
 */
export async function handleWorkflowRunCompleted(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as WorkflowRunCompletedEvent;
  if (pl.action !== 'completed' || pl.workflow_run?.conclusion !== 'failure') {
    return;
  }

  const repo = getRepoFromPayload(pl);
  if (!repo) return;

  const workflowName = pl.workflow_run?.name ?? pl.workflow?.name ?? '';
  const workflowPath = pl.workflow_run?.path ?? '';
  if (!looksLikeCodeProblem(workflowName) && !looksLikeCodeProblem(workflowPath)) {
    logger.info('Action-failure automation: skipped (not code-problem workflow)', {
      repo,
      workflowName,
      workflowPath,
    });
    return;
  }

  const config = await resolveAutomationConfig(repo, workspacePath);
  if (!config.actionFailureToIssue) {
    logger.info('Action-failure automation: disabled for workspace', { repo, workspacePath });
    return;
  }

  const run = pl.workflow_run;
  const dedupKeyRun = dedupKey('workflow_run', repo, run.id);
  if (shouldSkipDedup(dedupKeyRun)) {
    logger.info('Action-failure automation: skipped (duplicate run)', { repo, runId: run.id });
    return;
  }

  const title = `[CI] Fix failing workflow: ${workflowName || workflowPath || 'Unknown'}`;
  const body = buildWorkflowRunIssueBody(workflowName, workflowPath, run);

  const githubService = container.github;
  const issueNum = await githubService.createIssue(repo, title, body);
  if (issueNum) {
    markCreated(dedupKeyRun);
    logger.info('Action-failure automation: created issue', { repo, issueNum, workflowName });
  }
}

/**
 * Handle check_suite completed with conclusion failure.
 * Uses @octokit/webhooks-types CheckSuiteCompletedEvent.
 */
export async function handleCheckSuiteCompleted(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as CheckSuiteCompletedEvent;
  if (pl.action !== 'completed' || pl.check_suite?.conclusion !== 'failure') {
    return;
  }

  const repo = getRepoFromPayload(pl);
  if (!repo) return;

  const appName = pl.check_suite?.app?.name ?? '';
  if (!looksLikeCodeProblem(appName) && !appName) {
    logger.info('Action-failure automation: skipped (check_suite not code-problem app)', {
      repo,
      appName,
    });
    return;
  }

  const config = await resolveAutomationConfig(repo, workspacePath);
  if (!config.actionFailureToIssue) {
    logger.info('Action-failure automation: disabled for workspace', { repo, workspacePath });
    return;
  }

  const suite = pl.check_suite;
  const dedupKeySuite = dedupKey('check_suite', repo, suite.id);
  if (shouldSkipDedup(dedupKeySuite)) {
    logger.info('Action-failure automation: skipped (duplicate suite)', { repo, suiteId: suite.id });
    return;
  }

  const title = `[CI] Fix failing checks: ${appName || 'Check suite'}`;
  const body = buildCheckSuiteIssueBody(appName, suite);

  const githubService = container.github;
  const issueNum = await githubService.createIssue(repo, title, body);
  if (issueNum) {
    markCreated(dedupKeySuite);
    logger.info('Action-failure automation: created issue', { repo, issueNum, appName });
  }
}

async function resolveAutomationConfig(
  repo: string,
  workspacePath?: string
): Promise<WorkspaceAutomationConfig> {
  if (workspacePath) {
    return getWorkspaceAutomationConfig(workspacePath);
  }
  const projectData = await projectService.getProjectByGithubRepo(repo);
  return getWorkspaceAutomationConfig(projectData?.project?.workspacePath);
}
