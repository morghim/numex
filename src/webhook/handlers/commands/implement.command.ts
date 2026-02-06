/**
 * /implement command handler
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand } from '../../utils/webhook.helpers.js';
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
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const prTitle = String(prInfo.title || `PR #${prNumber}`);
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **/implement needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /implement\` on the issue.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
    const issueInfo = JSON.parse(issueView.stdout || '{}');
    const prompt = [
      `Implement the requested work for Issue #${linkedIssue} (triggered from PR #${prNumber}).`, '',
      `PR Title: ${prTitle}`, prInfo.url ? `PR URL: ${String(prInfo.url)}` : '',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '',
      `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
      issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
      issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
    ].filter(Boolean).join('\n');

    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/implement', workspacePath);
    await githubService.postComment(repo, issueNum,
      `🤖 **Implementation started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, linkedIssue, prNumber } });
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
  await githubService.postComment(repo, issueNum, `🤖 **Implementation started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, issueNumber: issueNum } });
}
