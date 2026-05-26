/**
 * /implement command handler
 */

import { container } from '../../../container.js';
import { stripMentionAndCommand, commandRunComment } from '../../utils/webhook.helpers.js';
import { getPRAndLinkedIssue } from '../../utils/pr-linked-issue.js';
import { getIssueDetailsForPrompt } from '../../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleImplementCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const extra = stripMentionAndCommand(comment?.body || '');

  if (isPR) {
    const prNumber = issueNum;
    const { pr, linkedIssueNumber, linkedIssue } = await getPRAndLinkedIssue(repo, prNumber);

    if (!linkedIssueNumber || !linkedIssue) {
      await githubService.postComment(repo, issueNum,
        commandRunComment('⚠️ **/implement needs a linked issue**\n\nI couldn\'t find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run `@numrh-saas /implement` on the issue.')
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const prompt = [
      `Implement the requested work for Issue #${linkedIssueNumber} (triggered from PR #${prNumber}).`, '',
      `PR Title: ${pr.title}`, pr.url ? `PR URL: ${pr.url}` : '',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '',
      `Issue Title: ${linkedIssue.title}`,
      linkedIssue.url ? `Issue URL: ${linkedIssue.url}` : '',
      linkedIssue.body ? `Issue Description:\n${linkedIssue.body}` : 'Issue Description: (empty)',
    ].filter(Boolean).join('\n');

    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssueNumber, linkedIssue, prompt, '/implement', workspacePath);
    await githubService.postComment(repo, issueNum,
      commandRunComment(`🤖 **Implementation started**\n\nLinked Issue: #${linkedIssueNumber}\nWorkflow ID: \`${workflowId}\``)
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, linkedIssue: linkedIssueNumber, prNumber } });
    return;
  }

  const issueDetails = await getIssueDetailsForPrompt(repo, issueNum);
  const issuePrompt = [
    `Implement the requested work for Issue #${issueNum}.`, '', `Title: ${issueDetails.title}`,
    issueDetails.url ? `URL: ${issueDetails.url}` : '',
    issueDetails.body ? `Description:\n${issueDetails.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, issuePrompt, '/implement', workspacePath);
  await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Implementation started**\n\nWorkflow ID: \`${workflowId}\``));
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, issueNumber: issueNum } });
}
