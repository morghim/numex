/**
 * Shared PR automation: auto-review, security scan, dependency audit, auto-fix, auto-merge on PR events.
 * Used by both workspace webhook and global webhook (when workspace is resolved from repo).
 */

import { logger } from '../../utils/logger.js';
import { getWorkspaceAutomationConfig } from './workspace-config.js';
import { startTemporalWorkflowIfNotRunning, workflowIdDeterministic } from '../../temporal/start-workflow.js';
import { prReviewWorkflow } from '../../temporal/workflows/pr-review.workflow.js';
import { securityScanWorkflow } from '../../temporal/workflows/security-scan.workflow.js';
import { dependencyAuditWorkflow } from '../../temporal/workflows/dependency-audit.workflow.js';
import { prFixWorkflow } from '../../temporal/workflows/pr-fix.workflow.js';
import { container } from '../../container.js';

const MAX_COOLDOWN_ENTRIES = 500;
const lastReviewStartByKey = new Map<string, number>();

export function getReviewCooldownKey(repo: string, prNumber: number): string {
  return `pr-review-${repo.replace(/\//g, '-')}-${prNumber}`;
}

export async function maybeStartAutoPRReview(
  repo: string,
  prNumber: number,
  action: string,
  workspacePath: string | undefined
): Promise<void> {
  if (!workspacePath) return;
  const config = await getWorkspaceAutomationConfig(workspacePath);
  const runOnOpen = action === 'opened' && config.autoReviewOnPR === true;
  const runOnPush = action === 'synchronize' && config.autoReReviewOnPush === true;
  const runOnReadyForReview = action === 'ready_for_review' && config.autoReviewOnReadyForReview === true;
  const runOnReopened = action === 'reopened' && (config.autoReviewOnPR === true || config.autoReReviewOnPush === true);
  if (!runOnOpen && !runOnPush && !runOnReadyForReview && !runOnReopened) return;

  const key = getReviewCooldownKey(repo, prNumber);
  const now = Date.now();
  const last = lastReviewStartByKey.get(key);
  const cooldownMs = config.reviewCooldownMs ?? 300_000;
  if (last !== undefined && now - last < cooldownMs) {
    logger.info('Auto PR review skipped (cooldown)', { repo, prNumber, key });
    return;
  }
  if (lastReviewStartByKey.size >= MAX_COOLDOWN_ENTRIES) {
    lastReviewStartByKey.clear();
  }
  lastReviewStartByKey.set(key, now);

  const workflowId = workflowIdDeterministic('pr-review', repo.replace(/\//g, '-'), prNumber);
  try {
    const result = await startTemporalWorkflowIfNotRunning({
      workflow: prReviewWorkflow,
      workflowId,
      args: [{ repo, prNumber, workspacePath, preReviewTools: config.preReviewTools }],
    });
    if (result === 'already_running') {
      logger.info('Auto PR review skipped (workflow already running)', { repo, prNumber });
    } else {
      logger.info('Auto PR review started', { repo, prNumber, workflowId });
    }
  } catch (err) {
    logger.error('Auto PR review start failed', {
      repo,
      prNumber,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function maybeStartAutoFixOnReviewChanges(
  repo: string,
  prNumber: number,
  reviewPayload: { state?: string; user?: { login?: string; type?: string } },
  workspacePath: string | undefined,
  isBotUser: (payload: { user?: { type?: string } }) => boolean
): Promise<void> {
  if (!workspacePath || reviewPayload?.state !== 'changes_requested') return;
  if (isBotUser(reviewPayload)) return;
  const config = await getWorkspaceAutomationConfig(workspacePath);
  if (!config.autoFixOnReviewChanges) return;

  const workflowId = workflowIdDeterministic('pr-fix', repo.replace(/\//g, '-'), prNumber);
  try {
    const result = await startTemporalWorkflowIfNotRunning({
      workflow: prFixWorkflow,
      workflowId,
      args: [{ repo, prNumber, workspacePath }],
    });
    if (result === 'already_running') {
      logger.info('Auto PR fix skipped (workflow already running)', { repo, prNumber });
    } else {
      logger.info('Auto PR fix started', { repo, prNumber, workflowId });
    }
  } catch (err) {
    logger.error('Auto PR fix start failed', {
      repo,
      prNumber,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function maybeStartSecurityScan(
  repo: string,
  prNumber: number,
  action: string,
  workspacePath: string | undefined
): Promise<void> {
  if (!workspacePath || (action !== 'opened' && action !== 'synchronize')) return;
  const config = await getWorkspaceAutomationConfig(workspacePath);
  if (!config.securityScanOnPR) return;
  try {
    await startTemporalWorkflowIfNotRunning({
      workflow: securityScanWorkflow,
      workflowId: workflowIdDeterministic('security-scan', repo.replace(/\//g, '-'), prNumber),
      args: [{
        repo,
        prNumber,
        workspacePath,
        autoRemediate: config.autoRemediateSecurity ?? 'pr_comment',
      }],
    });
    logger.info('Security scan started', { repo, prNumber });
  } catch (err) {
    logger.error('Security scan start failed', { repo, prNumber, error: err instanceof Error ? err.message : String(err) });
  }
}

export async function maybeStartDependencyAudit(
  repo: string,
  prNumber: number,
  action: string,
  workspacePath: string | undefined
): Promise<void> {
  if (!workspacePath || (action !== 'opened' && action !== 'synchronize')) return;
  const config = await getWorkspaceAutomationConfig(workspacePath);
  if (!config.dependencyAuditOnPR) return;
  try {
    await startTemporalWorkflowIfNotRunning({
      workflow: dependencyAuditWorkflow,
      workflowId: workflowIdDeterministic('dependency-audit', repo.replace(/\//g, '-'), prNumber),
      args: [{ repo, prNumber, workspacePath }],
    });
    logger.info('Dependency audit started', { repo, prNumber });
  } catch (err) {
    logger.error('Dependency audit start failed', { repo, prNumber, error: err instanceof Error ? err.message : String(err) });
  }
}

/**
 * When a human (or bot) submits an "approved" review and autoMergeOnApproval is enabled, merge the PR.
 * Skips when review is "changes_requested" or "commented". Posts comment on merge or failure.
 */
export async function maybeStartAutoMergeOnApproval(
  repo: string,
  prNumber: number,
  reviewPayload: { state?: string },
  workspacePath: string | undefined
): Promise<void> {
  if (!workspacePath || reviewPayload?.state !== 'approved') return;
  const config = await getWorkspaceAutomationConfig(workspacePath);
  if (!config.autoMergeOnApproval) return;

  const githubService = container.github;
  try {
    const result = await githubService.mergePullRequest(repo, prNumber, 'merge');
    if (result.merged) {
      await githubService.postComment(
        repo,
        prNumber,
        `✅ **Auto-merge:** PR #${prNumber} was merged (autoMergeOnApproval).\n\n<!-- numrh-saas:command-run -->`
      );
      logger.info('Auto-merge completed', { repo, prNumber });
    } else {
      await githubService.postComment(
        repo,
        prNumber,
        `⚠️ **Auto-merge skipped:** ${result.message ?? 'PR is not mergeable (e.g. checks failing or merge conflict).'}\n\n<!-- numrh-saas:command-run -->`
      );
    }
  } catch (err) {
    logger.error('Auto-merge failed', {
      repo,
      prNumber,
      error: err instanceof Error ? err.message : String(err),
    });
    try {
      await githubService.postComment(
        repo,
        prNumber,
        `❌ **Auto-merge failed:** ${err instanceof Error ? err.message : String(err)}\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }
  }
}
