/**
 * /refactor command handler
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, truncateForGitHub } from '../../utils/webhook.helpers.js';
import { runAllowlistedChecks, getIssueDetailsForPrompt } from '../../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleRefactorCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue } = ctx;
  const githubService = container.github;
  const sessionManager = container.sessionManager;
  const agentService = container.agentProcess;
  const commandRunService = container.commandRunService;

  const extra = stripMentionAndCommand(comment?.body || '');

  if (isPR) {
    const prNumber = issueNum;
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **/refactor needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /refactor\` on the issue.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
    if (sessionInfo?.snapshotWorkspacePath) {
      const prompt = ['Refactor the code to improve quality and maintainability.', 'Do not change behavior unless necessary.',
        extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
      const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
        resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
      });
      const check = await runAllowlistedChecks({ cwd: sessionInfo.snapshotWorkspacePath, mode: 'check', timeoutMs: 10 * 60 * 1000 });
      const body = ['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
        check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
        '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```', '', '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await githubService.postComment(repo, issueNum, truncateForGitHub(body));
      if (check.ok) {
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true, linkedIssue, prNumber } });
      } else {
        await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed', details: { linkedIssue, prNumber } });
      }
      return;
    }

    const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
    const issueInfo = JSON.parse(issueView.stdout || '{}');
    const prompt = [
      `Refactor and improve code quality for Issue #${linkedIssue} (triggered from PR #${prNumber}).`, '',
      `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
      issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
      issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '', 'After making changes, run `yarn build`.',
    ].filter(Boolean).join('\n');
    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/refactor', workspacePath);
    await githubService.postComment(repo, issueNum, `🤖 **Refactor started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, linkedIssue, prNumber } });
    return;
  }

  // Issue path
  const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
  if (sessionInfo?.snapshotWorkspacePath) {
    const prompt = ['Refactor the code to improve quality and maintainability.', 'Do not change behavior unless necessary.',
      extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
      resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
    });
    const check = await runAllowlistedChecks({ cwd: sessionInfo.snapshotWorkspacePath, mode: 'check', timeoutMs: 10 * 60 * 1000 });
    const body = ['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
      check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
      '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```', '', '<!-- numrh-saas:command-run -->',
    ].join('\n');
    await githubService.postComment(repo, issueNum, truncateForGitHub(body));
    if (check.ok) {
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true } });
    } else {
      await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed' });
    }
    return;
  }

  const details = await getIssueDetailsForPrompt(repo, issueNum);
  const prompt = [
    `Refactor and improve code quality for Issue #${issueNum}.`, '', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '', details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '', '', 'After making changes, run `yarn build`.',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/refactor', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Refactor started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, issueNumber: issueNum } });
}
