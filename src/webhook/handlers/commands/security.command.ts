/**
 * /security command handler
 */

import { container } from '../../../container.js';
import { createPRCheckoutSnapshot } from '../../utils/activity-wrappers.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleSecurityCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;
  const prReviewer = container.prReviewer;
  const workspaceSnapshot = container.workspaceSnapshot;

  if (!isPR) {
    await githubService.postComment(repo, issueNum, commandRunComment('⚠️ **/security is for PRs only**'));
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'security', skipped: true } });
    return;
  }

  const snapshotPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
  const review = await prReviewer.reviewPullRequest(repo, issueNum, snapshotPath);
  await workspaceSnapshot.cleanup(snapshotPath, workspacePath);
  const body = commandRunComment(`## Security review (REQUEST_CHANGES)\n\n${review.summary || '(no summary)'}`);
  const submitted = await githubService.submitRequestChangesReview(repo, issueNum, body, []);
  await commandRunService.markDone(workspacePath, commandKey, { url: submitted.url, json: { kind: 'security_review', prNumber: issueNum } });
  await githubService.postComment(repo, issueNum, commandRunComment(`✅ **Security review submitted**\n\n${submitted.url || '(URL unavailable)'}`));
}
