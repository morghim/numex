/**
 * /fix command handler
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleFixCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (linkedIssue) {
      const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
      const issueInfo = JSON.parse(issueView.stdout || '{}');
      const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, undefined, '/fix', workspacePath);
      await githubService.postComment(repo, issueNum, `🤖 **Fix started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId, linkedIssue } });
      return;
    }
    await githubService.postComment(repo, issueNum,
      `⚠️ **Fix requested**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /fix\` on the issue.\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', skipped: true, reason: 'no_linked_issue' } });
    return;
  }

  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, undefined, '/fix', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Fix started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId } });
}
