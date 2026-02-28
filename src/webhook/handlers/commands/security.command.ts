/**
 * /security command handler
 * Starts the security scan workflow (SAST + dependency audit + secrets scan).
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleSecurityCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(repo, issueNum, commandRunComment('⚠️ **/security is for PRs only**'));
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'security', skipped: true } });
    return;
  }

  const prNumber = issueNum;
  const { securityScanWorkflow } = await import('../../../temporal/workflows/security-scan.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
  const id = makeWorkflowId('security-scan', repo.replace(/\//g, '-'), prNumber);
  await startTemporalWorkflow({
    workflow: securityScanWorkflow,
    workflowId: id,
    args: [{ repo, prNumber, workspacePath, autoRemediate: 'pr_comment' }],
  });
  await githubService.postComment(
    repo,
    issueNum,
    commandRunComment('🔒 **Security scan workflow started**\n\nRunning Semgrep, dependency audit, and secrets scan. Results will be posted as a comment when complete.')
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'security_scan', workflowId: id } });
}
