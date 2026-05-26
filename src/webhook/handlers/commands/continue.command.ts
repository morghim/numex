/**
 * /continue command handler
 * Always delegates to agentCoordinationWorkflow via Temporal.
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, commandRunComment } from '../../utils/webhook.helpers.js';
import { getPRAndLinkedIssue } from '../../utils/pr-linked-issue.js';
import { getIssueDetailsForPrompt } from '../../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleContinueCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const extra = stripMentionAndCommand(comment?.body || '');

  let targetIssueNum = issueNum;
  let targetIssue: typeof issue = issue;

  if (isPR) {
    const prNumber = issueNum;
    const { linkedIssueNumber, linkedIssue } = await getPRAndLinkedIssue(repo, prNumber);

    if (!linkedIssueNumber) {
      await githubService.postComment(repo, issueNum,
        commandRunComment('⚠️ **/continue needs a linked issue**\n\nCouldn\'t find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run `/continue` on the issue directly.')
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    targetIssueNum = linkedIssueNumber;
    targetIssue = (linkedIssue ?? issue) as typeof issue;
    if (!linkedIssue) {
      logger.warn(`⚠️ Could not fetch linked issue #${linkedIssueNumber}`);
    }
  }

  // Build prompt with issue details
  const details = await getIssueDetailsForPrompt(repo, targetIssueNum);
  const prompt = [
    `Continue work for Issue #${targetIssueNum}.`, '', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '',
    details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
  ].filter(Boolean).join('\n');

  // Always use the agentCoordinationWorkflow via Temporal
  const workflowId = await startAgentWorkflowForIssue(repo, targetIssueNum, targetIssue, prompt, '/continue', workspacePath);
  await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Continue started**\n\nWorkflow ID: \`${workflowId}\``));
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', workflowId, issueNumber: targetIssueNum } });
}
