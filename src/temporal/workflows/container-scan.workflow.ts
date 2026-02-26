/**
 * Container scan workflow (Trivy image scan).
 * Input: image ref (e.g. ghcr.io/owner/repo:sha). Runs Trivy, returns vuln summary.
 * Trigger: from workflow_run / registry_package webhook or deploy pipeline step.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as securityScanActivities from '../activities/security-scan.activities.js';

export interface ContainerScanWorkflowInput {
  imageRef: string;
  /** Optional: post results to PR as comment (repo + prNumber). */
  postToPR?: { repo: string; prNumber: number };
}

export interface ContainerScanWorkflowOutput {
  success: boolean;
  vulnCount: number;
  criticalCount: number;
  highCount: number;
  error?: string;
}

const { runTrivyScanActivity } = proxyActivities<typeof securityScanActivities>({
  startToCloseTimeout: '15 minutes',
  retry: { maximumAttempts: 1 },
});

const { createIssueCommentActivity } = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 1 },
});

export async function containerScanWorkflow(
  input: ContainerScanWorkflowInput
): Promise<ContainerScanWorkflowOutput> {
  log.info('Container scan workflow started', { imageRef: input.imageRef });
  try {
    const result = await runTrivyScanActivity(input.imageRef, 'image');
    const vulns = result.vulns ?? [];
    const criticalCount = vulns.filter((v) => v.severity === 'critical').length;
    const highCount = vulns.filter((v) => v.severity === 'high').length;
    if (input.postToPR && (criticalCount > 0 || highCount > 0 || vulns.length > 0)) {
      const body = [
        '## Container scan results',
        `**Image:** \`${input.imageRef}\``,
        `**Vulnerabilities:** ${vulns.length} (${criticalCount} critical, ${highCount} high)`,
        '',
        vulns.slice(0, 15).map((v) => `- [${v.severity}] ${v.pkg ?? ''} ${v.title ?? ''} ${v.fixedVersion ?? ''}`).join('\n'),
        vulns.length > 15 ? `\n... and ${vulns.length - 15} more.` : '',
      ].join('\n');
      await createIssueCommentActivity(input.postToPR.repo, input.postToPR.prNumber, body);
    }
    return {
      success: true,
      vulnCount: vulns.length,
      criticalCount,
      highCount,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error('Container scan workflow failed', { error: msg });
    return {
      success: false,
      vulnCount: 0,
      criticalCount: 0,
      highCount: 0,
      error: msg,
    };
  }
}
