/**
 * /scope, /explain, /summarize, /closeout command handler
 */

import { container } from '../../../container.js';
import { execCommand } from '../../../utils/shell.js';
import { createPRCheckoutSnapshot } from '../../utils/activity-wrappers.js';
import type { CmdContext } from './types.js';

export async function handleAgentNLCommand(ctx: CmdContext & { command: string }): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, command } = ctx;
  const githubService = container.github;
  const sessionManager = container.sessionManager;
  const workspaceSnapshot = container.workspaceSnapshot;
  const agentService = container.agentProcess;
  const commandRunService = container.commandRunService;

  const prompt = (() => {
    if (command === '/scope') return `Provide the minimal change scope for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. List impacted files/areas and a rollback strategy.`;
    if (command === '/explain') return `Explain how the current implementation works for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. Reference key modules and flows briefly.`;
    if (command === '/summarize') return `Summarize the thread for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`} into requirements, acceptance criteria, and open questions.`;
    return `Write closeout notes for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}: summary, risk, and verification checklist.`;
  })();

  let runPath = workspacePath;
  let cleanup = false;
  let resumeSessionId: string | undefined;

  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;
    if (linkedIssue) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
      if (sessionInfo?.snapshotWorkspacePath) {
        runPath = sessionInfo.snapshotWorkspacePath;
        resumeSessionId = sessionInfo.sessionId ?? undefined;
      }
    }
    if (runPath === workspacePath) {
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
      cleanup = true;
    }
  } else {
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      runPath = sessionInfo.snapshotWorkspacePath;
      resumeSessionId = sessionInfo.sessionId ?? undefined;
    }
  }

  try {
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, { timeout: 10 * 60 * 1000, resumeSessionId });
    await githubService.postComment(repo, issueNum, `${responseText.substring(0, 50000)}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: command.slice(1) } });
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}
