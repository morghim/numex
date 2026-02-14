/**
 * /continue command handler
 * Always delegates to agentCoordinationWorkflow via Temporal.
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand } from '../../utils/webhook.helpers.js';
import { getIssueDetailsForPrompt } from '../../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleContinueCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const extra = stripMentionAndCommand(comment?.body || '');

  // For PRs, resolve the linked issue number and delegate to the workflow
  let targetIssueNum = issueNum;
  let targetIssue = issue;

  if (isPR) {
    const prNumber = issueNum;
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **/continue needs a linked issue**\n\nCouldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`/continue\` on the issue directly.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    targetIssueNum = linkedIssue;
    try {
      const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
      targetIssue = JSON.parse(issueView.stdout || '{}');
    } catch (err) {
      logger.warn(`⚠️ Could not fetch linked issue #${linkedIssue}: ${err instanceof Error ? err.message : String(err)}`);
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
  await githubService.postComment(repo, issueNum, `🤖 **Continue started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', workflowId, issueNumber: targetIssueNum } });
}
