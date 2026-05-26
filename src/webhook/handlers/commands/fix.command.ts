/**
 * /fix command handler
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import { getPRAndLinkedIssue } from '../../utils/pr-linked-issue.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleFixCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (isPR) {
    const { linkedIssueNumber, linkedIssue } = await getPRAndLinkedIssue(repo, issueNum);

    if (linkedIssueNumber != null && linkedIssue) {
      const workflowId = await startAgentWorkflowForIssue(repo, linkedIssueNumber, linkedIssue, undefined, '/fix', workspacePath);
      await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Fix started**\n\nLinked Issue: #${linkedIssueNumber}\nWorkflow ID: \`${workflowId}\``));
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId, linkedIssue: linkedIssueNumber } });
      return;
    }
    await githubService.postComment(repo, issueNum,
      commandRunComment('⚠️ **Fix requested**\n\nI couldn\'t find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run `@numrh-saas /fix` on the issue.')
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', skipped: true, reason: 'no_linked_issue' } });
    return;
  }

  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, undefined, '/fix', workspacePath);
  await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Fix started**\n\nWorkflow ID: \`${workflowId}\``));
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId } });
}
