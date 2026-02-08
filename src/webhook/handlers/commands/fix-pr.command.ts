/**
 * /fix-pr command handler
 * Reads review comments on a PR, runs the agent to fix them, and pushes fixes.
 */

import { container } from '../../../container.js';
import type { CmdContext } from './types.js';

export async function handleFixPRCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(
      repo,
      issueNum,
      `⚠️ **/fix-pr is for Pull Requests only**\n\nPlease run this command on a PR comment thread.\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, {
      url: null,
      json: { kind: 'fix-pr', skipped: true, reason: 'not_a_pr' },
    });
    return;
  }

  const prNumber = issueNum;
  const { prFixWorkflow } = await import('../../../temporal/workflows/pr-fix.workflow.js');
  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');
  const temporalCfg = getTemporalConfig();
  const workflowId = `pr-fix-${repo.replace(/\//g, '-')}-${prNumber}-${Date.now()}`;
  const temporalClient = await createTemporalClient();

  await temporalClient.workflow.start(prFixWorkflow, {
    taskQueue: temporalCfg.taskQueue,
    workflowId,
    args: [{ repo, prNumber, workspacePath, commandKey }],
  });

  await githubService.postComment(
    repo,
    issueNum,
    `🔧 **PR fix workflow started**\n\nReading review comments and applying fixes. You'll get a comment when done.\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
  );
}
