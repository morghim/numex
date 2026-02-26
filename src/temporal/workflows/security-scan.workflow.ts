/**
 * Security scan workflow (per PR or on-demand).
 * Checkout PR → Semgrep + dependency audit + secrets scan → post PR comment or create issue.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as fileActivities from '../activities/file.activities.js';
import type * as securityScanActivities from '../activities/security-scan.activities.js';

export interface SecurityScanWorkflowInput {
  repo: string;
  prNumber: number;
  workspacePath: string;
  /** How to remediate: post comment on PR, create issue, or block (block = comment with failure summary) */
  autoRemediate?: 'issue' | 'pr_comment' | 'block';
}

export interface SecurityScanWorkflowOutput {
  success: boolean;
  semgrepCount: number;
  vulnCount: number;
  secretsCount: number;
  commentPosted: boolean;
  issueCreated: boolean;
  error?: string;
}

const {
  createPRCheckoutWorktreeActivity,
  createIssueCommentActivity,
  createIssueActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});

const { cleanupWorkspaceSnapshotActivity } = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 2 },
});

const {
  runSemgrepActivity,
  runDependencyAuditActivity,
  runSecretsScanActivity,
} = proxyActivities<typeof securityScanActivities>({
  startToCloseTimeout: '8 minutes',
  retry: { maximumAttempts: 1 },
});

export async function securityScanWorkflow(
  input: SecurityScanWorkflowInput
): Promise<SecurityScanWorkflowOutput> {
  log.info('Security scan workflow started', { repo: input.repo, prNumber: input.prNumber });
  let snapshotPath: string | null = null;

  try {
    snapshotPath = await createPRCheckoutWorktreeActivity(
      input.repo,
      input.prNumber,
      input.workspacePath
    );
    log.info('PR checkout created', { snapshotPath });

    const [semgrepResult, auditResult, secretsResult] = await Promise.all([
      runSemgrepActivity(snapshotPath),
      runDependencyAuditActivity(snapshotPath),
      runSecretsScanActivity(snapshotPath),
    ]);

    const semgrepCount = semgrepResult.findings?.length ?? 0;
    const vulnCount = auditResult.vulns?.length ?? 0;
    const secretsCount = secretsResult.findings?.length ?? 0;

    log.info('Security scan results', {
      semgrep: semgrepCount,
      vulns: vulnCount,
      secrets: secretsCount,
    });

    const lines: string[] = [
      '## Security scan results',
      '',
      `| Tool | Findings |`,
      `|------|----------|`,
      `| Semgrep (SAST) | ${semgrepCount} |`,
      `| Dependency audit | ${vulnCount} |`,
      `| Secrets | ${secretsCount} |`,
      '',
    ];
    if (semgrepCount > 0) {
      lines.push('### Semgrep (sample)');
      semgrepResult.findings!.slice(0, 10).forEach((f) => {
        lines.push(`- \`${f.path}:${f.line}\` [${f.severity}] ${f.message}`);
      });
      if (semgrepCount > 10) lines.push(`... and ${semgrepCount - 10} more.`);
      lines.push('');
    }
    if (vulnCount > 0) {
      lines.push('### Dependency vulnerabilities (sample)');
      auditResult.vulns!.slice(0, 10).forEach((v) => {
        lines.push(`- **${v.package}** [${v.severity}] ${v.fixAvailable ?? ''}`);
      });
      if (vulnCount > 10) lines.push(`... and ${vulnCount - 10} more.`);
      lines.push('');
    }
    if (secretsCount > 0) {
      lines.push('### Potential secrets (sample)');
      secretsResult.findings!.slice(0, 5).forEach((s) => {
        lines.push(`- \`${s.path}:${s.line}\` ${s.type}`);
      });
      if (secretsCount > 5) lines.push(`... and ${secretsCount - 5} more.`);
    }
    const body = lines.join('\n');

    const remediate = input.autoRemediate ?? 'pr_comment';
    let commentPosted = false;
    let issueCreated = false;

    if (remediate === 'pr_comment' || remediate === 'block') {
      await createIssueCommentActivity(input.repo, input.prNumber, body);
      commentPosted = true;
    }
    if (remediate === 'issue' && (semgrepCount > 0 || vulnCount > 0 || secretsCount > 0)) {
      const title = `[Security scan] PR #${input.prNumber}: ${semgrepCount} SAST, ${vulnCount} deps, ${secretsCount} secrets`;
      const issueNum = await createIssueActivity(input.repo, title, body);
      if (issueNum) issueCreated = true;
    }

    return {
      success: true,
      semgrepCount,
      vulnCount,
      secretsCount,
      commentPosted,
      issueCreated,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error('Security scan workflow failed', { error: msg });
    return {
      success: false,
      semgrepCount: 0,
      vulnCount: 0,
      secretsCount: 0,
      commentPosted: false,
      issueCreated: false,
      error: msg,
    };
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

/** Input for secrets-only scan (e.g. on push). No PR checkout; scans workspace at path. */
export interface SecretsScanOnPushWorkflowInput {
  workspacePath: string;
  /** Optional: repo for workflow ID uniqueness (e.g. owner-repo) */
  repoSlug?: string;
}

export interface SecretsScanOnPushWorkflowOutput {
  success: boolean;
  secretsCount: number;
  error?: string;
}

/**
 * Run secrets scan on a workspace path (e.g. triggered by push when secretsScanOnPush is enabled).
 */
export async function secretsScanOnPushWorkflow(
  input: SecretsScanOnPushWorkflowInput
): Promise<SecretsScanOnPushWorkflowOutput> {
  log.info('Secrets scan (on push) started', { workspacePath: input.workspacePath });
  try {
    const result = await runSecretsScanActivity(input.workspacePath);
    const count = result.findings?.length ?? 0;
    log.info('Secrets scan (on push) completed', { count });
    return { success: true, secretsCount: count };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error('Secrets scan (on push) failed', { error: msg });
    return { success: false, secretsCount: 0, error: msg };
  }
}
