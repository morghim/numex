/**
 * Dependency audit workflow (per PR or scheduled).
 * Checkout PR → run dependency audit → post PR comment with summary.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as fileActivities from '../activities/file.activities.js';
import type * as securityScanActivities from '../activities/security-scan.activities.js';

export interface DependencyAuditWorkflowInput {
  repo: string;
  prNumber: number;
  workspacePath: string;
}

export interface DependencyAuditWorkflowOutput {
  success: boolean;
  vulnCount: number;
  commentPosted: boolean;
  error?: string;
}

const {
  createPRCheckoutWorktreeActivity,
  createIssueCommentActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});

const { cleanupWorkspaceSnapshotActivity } = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 2 },
});

const { runDependencyAuditActivity } = proxyActivities<typeof securityScanActivities>({
  startToCloseTimeout: '5 minutes',
  retry: { maximumAttempts: 1 },
});

export async function dependencyAuditWorkflow(
  input: DependencyAuditWorkflowInput
): Promise<DependencyAuditWorkflowOutput> {
  log.info('Dependency audit workflow started', { repo: input.repo, prNumber: input.prNumber });
  let snapshotPath: string | null = null;

  try {
    snapshotPath = await createPRCheckoutWorktreeActivity(
      input.repo,
      input.prNumber,
      input.workspacePath
    );
    const result = await runDependencyAuditActivity(snapshotPath);
    const vulnCount = result.vulns?.length ?? 0;

    const lines: string[] = [
      '## Dependency audit results',
      '',
      `**Vulnerabilities found:** ${vulnCount}`,
      '',
    ];
    if (vulnCount > 0) {
      result.vulns!.slice(0, 20).forEach((v) => {
        lines.push(`- **${v.package}** [${v.severity}] ${v.fixAvailable ?? ''}`);
      });
      if (vulnCount > 20) lines.push(`... and ${vulnCount - 20} more.`);
    }
    await createIssueCommentActivity(input.repo, input.prNumber, lines.join('\n'));

    return { success: true, vulnCount, commentPosted: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error('Dependency audit workflow failed', { error: msg });
    return { success: false, vulnCount: 0, commentPosted: false, error: msg };
  } finally {
    if (snapshotPath) {
      try {
        await cleanupWorkspaceSnapshotActivity(snapshotPath, input.workspacePath);
      } catch {
        // ignore
      }
    }
  }
}
