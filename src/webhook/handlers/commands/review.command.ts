/**
 * /review command handler
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import type { CmdContext } from './types.js';

export async function handleReviewCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(repo, issueNum, `⚠️ **/review is for Pull Requests only**\n\nPlease run this command on a PR comment thread.\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', skipped: true, reason: 'not_a_pr' } });
    return;
  }

  const prNumber = issueNum;
  const { prReviewWorkflow } = await import('../../../temporal/workflows/pr-review.workflow.js');
  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');
  const temporalCfg = getTemporalConfig();
  const workflowId = `pr-review-${repo.replace(/\//g, '-')}-${prNumber}-${Date.now()}`;
  const temporalClient = await createTemporalClient();
  await temporalClient.workflow.start(prReviewWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, prNumber, workspacePath, commandKey }] });
  await githubService.postComment(repo, issueNum,
    `🔍 **PR review workflow started**\n\nReview will run in the background. You will get a comment when the review is complete (with inline comments and REQUEST_CHANGES/APPROVE).\n\n<!-- numrh-saas:command-run -->`
  );
}
