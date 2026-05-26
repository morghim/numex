/**
 * /review command handler
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleReviewCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(repo, issueNum, commandRunComment('⚠️ **/review is for Pull Requests only**\n\nPlease run this command on a PR comment thread.'));
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', skipped: true, reason: 'not_a_pr' } });
    return;
  }

  const prNumber = issueNum;
  const { prReviewWorkflow } = await import('../../../temporal/workflows/pr-review.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
  const id = makeWorkflowId('pr-review', repo.replace(/\//g, '-'), prNumber);
  await startTemporalWorkflow({
    workflow: prReviewWorkflow,
    workflowId: id,
    args: [{ repo, prNumber, workspacePath, commandKey }],
  });
  await githubService.postComment(repo, issueNum,
    commandRunComment('🔍 **PR review workflow started**\n\nReview will run in the background. You will get a comment when the review is complete (with inline comments and REQUEST_CHANGES/APPROVE).')
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', workflowId: id } });
}
