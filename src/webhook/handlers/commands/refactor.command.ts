/**
 * /refactor command handler
 */

import { container } from '../../../container.js';
import { stripMentionAndCommand, truncateForGitHub, commandRunComment } from '../../utils/webhook.helpers.js';
import { getPRAndLinkedIssue } from '../../utils/pr-linked-issue.js';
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
    const { linkedIssueNumber, linkedIssue } = await getPRAndLinkedIssue(repo, prNumber);

    if (!linkedIssueNumber) {
      await githubService.postComment(repo, issueNum,
        commandRunComment('⚠️ **/refactor needs a linked issue**\n\nI couldn\'t find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run `@numrh-saas /refactor` on the issue.')
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssueNumber);
    if (sessionInfo?.snapshotWorkspacePath) {
      const prompt = ['Refactor the code to improve quality and maintainability.', 'Do not change behavior unless necessary.',
        extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
      const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
        resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
      });
      const check = await runAllowlistedChecks({ cwd: sessionInfo.snapshotWorkspacePath, mode: 'check', timeoutMs: 10 * 60 * 1000 });
      const body = commandRunComment(['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
        check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
        '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```',
      ].join('\n'));
      await githubService.postComment(repo, issueNum, truncateForGitHub(body));
      if (check.ok) {
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true, linkedIssue: linkedIssueNumber, prNumber } });
      } else {
        await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed', details: { linkedIssue: linkedIssueNumber, prNumber } });
      }
      return;
    }

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum, commandRunComment(`⚠️ **/refactor** Could not load issue #${linkedIssueNumber}.`));
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', skipped: true, reason: 'issue_fetch_failed', prNumber } });
      return;
    }

    const prompt = [
      `Refactor and improve code quality for Issue #${linkedIssueNumber} (triggered from PR #${prNumber}).`, '',
      `Issue Title: ${linkedIssue.title}`,
      linkedIssue.url ? `Issue URL: ${linkedIssue.url}` : '',
      linkedIssue.body ? `Issue Description:\n${linkedIssue.body}` : 'Issue Description: (empty)',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '', 'After making changes, run `yarn build`.',
    ].filter(Boolean).join('\n');
    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssueNumber, linkedIssue, prompt, '/refactor', workspacePath);
    await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Refactor started**\n\nLinked Issue: #${linkedIssueNumber}\nWorkflow ID: \`${workflowId}\``));
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, linkedIssue: linkedIssueNumber, prNumber } });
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
    const body = commandRunComment(['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
      check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
      '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```',
    ].join('\n'));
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
  await githubService.postComment(repo, issueNum, commandRunComment(`🤖 **Refactor started**\n\nWorkflow ID: \`${workflowId}\``));
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, issueNumber: issueNum } });
}
