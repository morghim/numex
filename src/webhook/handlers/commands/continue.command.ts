/**
 * /continue command handler
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, truncateForGitHub } from '../../utils/webhook.helpers.js';
import { createPRCheckoutSnapshot, getIssueDetailsForPrompt } from '../../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleContinueCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue } = ctx;
  const githubService = container.github;
  const sessionManager = container.sessionManager;
  const workspaceSnapshot = container.workspaceSnapshot;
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

    let runPath = workspacePath;
    let cleanup = false;
    let resumeSessionId: string | undefined;
    if (linkedIssue) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
      if (sessionInfo?.snapshotWorkspacePath) {
        runPath = sessionInfo.snapshotWorkspacePath;
        resumeSessionId = sessionInfo.sessionId || undefined;
      }
    }
    if (runPath === workspacePath) {
      runPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
      cleanup = true;
    }
    // Safety: runPath must never be the project root
    if (runPath === workspacePath) {
      logger.error('❌ SAFETY: /continue PR path runPath equals project workspacePath — refusing to run agent in main repo', {
        runPath,
        workspacePath,
        prNumber,
      });
      await githubService.postComment(repo, issueNum, `❌ **Continue failed**\n\nCould not create isolated workspace for PR #${prNumber}. Agent will not run in the main repo.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Cannot run agent in project root', details: { prNumber } });
      return;
    }
    try {
      const prompt = [
        'Continue the previous work.',
        extra ? `Extra instructions from user comment:\n${extra}` : '',
        '',
        `⛔ STRICT RULE: You MUST ONLY edit files inside your workspace: \`${runPath}\`. NEVER edit files outside this path. NEVER \`cd\` to a different directory.`,
      ].filter(Boolean).join('\n');
      const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, { resumeSessionId, timeout: 10 * 60 * 1000 });
      const prUpdate = await githubService.updatePullRequestFromWorkspace(repo, prNumber, runPath,
        linkedIssue ? `Continue work (PR #${prNumber}, issue #${linkedIssue})` : `Continue work (PR #${prNumber})`
      );
      const prLine = prUpdate?.url ? `\n\nPR updated: ${prUpdate.url}` : '';
      await githubService.postComment(repo, issueNum, `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: prUpdate?.url || null, json: { kind: 'continue', prNumber, linkedIssue: linkedIssue || null, updatedPR: !!prUpdate } });
      return;
    } finally {
      if (cleanup && runPath && runPath !== workspacePath) {
        await workspaceSnapshot.cleanup(runPath, workspacePath);
      }
    }
  }

  // Issue: resume if session exists
  const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
  if (sessionInfo?.snapshotWorkspacePath) {
    // Safety: snapshot workspace must not be the project root
    if (sessionInfo.snapshotWorkspacePath === workspacePath) {
      logger.error('❌ SAFETY: session snapshotWorkspacePath equals project workspacePath — refusing to run agent in main repo', {
        snapshotWorkspacePath: sessionInfo.snapshotWorkspacePath,
        workspacePath,
        issueNum,
      });
      await githubService.postComment(repo, issueNum, `❌ **Continue failed**\n\nSession workspace equals project root. Agent will not run in the main repo.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Cannot run agent in project root', details: { issueNum } });
      return;
    }
    const prompt = [
      'Continue the previous work.',
      extra ? `Extra instructions from user comment:\n${extra}` : '',
      '',
      `⛔ STRICT RULE: You MUST ONLY edit files inside your workspace: \`${sessionInfo.snapshotWorkspacePath}\`. NEVER edit files outside this path. NEVER \`cd\` to a different directory.`,
    ].filter(Boolean).join('\n');
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
      resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
    });
    const prInfo = await githubService.createDraftPullRequest(repo, issueNum, sessionInfo.snapshotWorkspacePath, {
      title: `[Draft] Continue - Issue #${issueNum}`, commitMessage: `Continue work for issue #${issueNum}`,
    });
    const prLine = prInfo?.url ? `\n\nPR: ${prInfo.url}` : '';
    await githubService.postComment(repo, issueNum, `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: prInfo?.url || null, json: { kind: 'continue', resumed: true, issueNumber: issueNum, prCreatedOrUpdated: !!prInfo } });
    return;
  }

  const details = await getIssueDetailsForPrompt(repo, issueNum);
  const prompt = [
    `Continue work for Issue #${issueNum}.`, '', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '', details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/continue', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Continue started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', workflowId, issueNumber: issueNum } });
}
