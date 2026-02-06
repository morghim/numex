/**
 * /commit-push command handler
 */

import { container } from '../../../container.js';
import { config } from '../../../config/index.js';
import { execCommand, escapeShell } from '../../../utils/shell.js';
import { stripMentionAndCommand } from '../../utils/webhook.helpers.js';
import { buildGitRemoteUrl } from '../../../services/github.js';
import { resolveSnapshotWorkspaceForIssue, createPRCheckoutSnapshot } from '../../utils/activity-wrappers.js';
import type { CmdContext } from './types.js';

export async function handleCommitPushCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey } = ctx;
  const githubService = container.github;
  const sessionManager = container.sessionManager;
  const workspaceSnapshot = container.workspaceSnapshot;
  const commandRunService = container.commandRunService;

  const commitMessage = stripMentionAndCommand(comment?.body || '').trim();

  if (!commitMessage) {
    await githubService.postComment(repo, issueNum,
      `⚠️ **Commit message required**\n\nPlease provide a commit message after the command:\n\`@numrh-saas /commit-push Your commit message here\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_commit_message' } });
    return;
  }

  let runPath = workspacePath;
  let cleanup = false;

  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url,headRefName`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;
    if (linkedIssue) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
      if (sessionInfo?.snapshotWorkspacePath) runPath = sessionInfo.snapshotWorkspacePath;
    }
    if (runPath === workspacePath) {
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
      cleanup = true;
    }
  } else {
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      runPath = sessionInfo.snapshotWorkspacePath;
    } else {
      const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum);
      runPath = resolved.workspacePath;
      cleanup = resolved.cleanupWorkspace;
    }
  }

  try {
    try { await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --git-dir > /dev/null 2>&1`); } catch {
      await githubService.postComment(repo, issueNum, `❌ **Not a git repository**\n\nThe workspace path is not a git repository: \`${runPath}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Not a git repository', details: { runPath } });
      return;
    }

    const statusResult = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusResult.stdout.trim()) {
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nThere are no uncommitted changes in the workspace.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes' } });
      return;
    }

    await execCommand(`cd ${escapeShell(runPath)} && git add -A`);
    const statusAfterStage = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nNo changes were staged for commit.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes_after_stage' } });
      return;
    }

    await execCommand(`cd ${escapeShell(runPath)} && git commit -m ${escapeShell(commitMessage)}`);
    const branchResult = await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --abbrev-ref HEAD`);
    const branchName = branchResult.stdout.trim();
    if (!branchName) throw new Error('Could not determine current branch name');

    try { await execCommand(`cd ${escapeShell(runPath)} && git remote get-url origin`); } catch {
      const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
      await execCommand(`cd ${escapeShell(runPath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`);
    }

    try {
      await execCommand(`cd ${escapeShell(runPath)} && git push origin ${escapeShell(branchName)}`);
    } catch (pushError: any) {
      const pushErrorMsg = pushError instanceof Error ? pushError.message : String(pushError);
      await githubService.postComment(repo, issueNum,
        `❌ **Push failed**\n\nError: ${pushErrorMsg}\n\nBranch: \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Push failed', details: { branchName, error: pushErrorMsg } });
      return;
    }

    await githubService.postComment(repo, issueNum,
      `✅ **Commit and push successful**\n\n- **Commit message:** \`${commitMessage}\`\n- **Branch:** \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', branchName, commitMessage, success: true } });
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await githubService.postComment(repo, issueNum, `❌ **Commit-push failed**\n\nError: ${errorMsg}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markFailed(workspacePath, commandKey, { message: errorMsg, details: { runPath } });
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}
