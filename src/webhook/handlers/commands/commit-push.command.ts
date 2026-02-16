/**
 * /commit-push command handler
 */

import { container } from '../../../container.js';
import { config } from '../../../config/index.js';
import { execCommand, escapeShell } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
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

  logger.info('📝 [/commit-push] Command started', { repo, issueNum, isPR, workspacePath });

  const commitMessage = stripMentionAndCommand(comment?.body || '').trim();

  if (!commitMessage) {
    logger.warn('⚠️ [/commit-push] No commit message provided');
    await githubService.postComment(repo, issueNum,
      `⚠️ **Commit message required**\n\nPlease provide a commit message after the command:\n\`@numrh-saas /commit-push Your commit message here\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_commit_message' } });
    return;
  }

  logger.info('📝 [/commit-push] Commit message:', commitMessage);

  let runPath = workspacePath;
  let cleanup = false;

  if (isPR) {
    logger.info(`📝 [/commit-push] PR mode — resolving workspace for PR #${issueNum}`);
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url,headRefName`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;
    logger.info(`📝 [/commit-push] Linked issue: ${linkedIssue || 'none'}`);

    if (linkedIssue) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
      if (sessionInfo?.snapshotWorkspacePath) {
        runPath = sessionInfo.snapshotWorkspacePath;
        logger.info(`📝 [/commit-push] Using session snapshot workspace: ${runPath}`);
      }
    }
    if (runPath === workspacePath) {
      logger.info(`📝 [/commit-push] Creating PR checkout snapshot for PR #${issueNum}`);
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
      cleanup = true;
      logger.info(`📝 [/commit-push] PR snapshot created: ${runPath}`);
    }
  } else {
    logger.info(`📝 [/commit-push] Issue mode — resolving workspace for issue #${issueNum}`);
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      runPath = sessionInfo.snapshotWorkspacePath;
      logger.info(`📝 [/commit-push] Using session snapshot workspace: ${runPath}`);
    } else {
      logger.info(`📝 [/commit-push] No session found, resolving snapshot workspace (workspacePath override: ${workspacePath})`);
      const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum, workspacePath);
      runPath = resolved.workspacePath;
      cleanup = resolved.cleanupWorkspace;
      logger.info(`📝 [/commit-push] Resolved snapshot workspace: ${runPath} (cleanup: ${cleanup})`);
    }
  }

  logger.info(`📝 [/commit-push] Final runPath: ${runPath}`);

  try {
    try { await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --git-dir > /dev/null 2>&1`); } catch {
      logger.error(`❌ [/commit-push] Not a git repository: ${runPath}`);
      await githubService.postComment(repo, issueNum, `❌ **Not a git repository**\n\nThe workspace path is not a git repository: \`${runPath}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Not a git repository', details: { runPath } });
      return;
    }

    const statusResult = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusResult.stdout.trim()) {
      logger.info('ℹ️ [/commit-push] No uncommitted changes found');
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nThere are no uncommitted changes in the workspace.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes' } });
      return;
    }

    logger.info('📋 [/commit-push] Staging all changes...');
    await execCommand(`cd ${escapeShell(runPath)} && git add -A`);
    const statusAfterStage = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️ [/commit-push] No changes after staging');
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nNo changes were staged for commit.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes_after_stage' } });
      return;
    }

    logger.info(`💾 [/commit-push] Committing: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(runPath)} && git commit -m ${escapeShell(commitMessage)}`);
    const branchResult = await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --abbrev-ref HEAD`);
    const branchName = branchResult.stdout.trim();
    if (!branchName) throw new Error('Could not determine current branch name');
    logger.info(`📝 [/commit-push] Current branch: ${branchName}`);

    try { await execCommand(`cd ${escapeShell(runPath)} && git remote get-url origin`); } catch {
      logger.info('📝 [/commit-push] No origin remote, setting up...');
      const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
      await execCommand(`cd ${escapeShell(runPath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`);
    }

    logger.info(`📤 [/commit-push] Pushing to origin/${branchName}...`);
    try {
      await execCommand(`cd ${escapeShell(runPath)} && git push origin ${escapeShell(branchName)}`);
    } catch (pushError: unknown) {
      const pushErrorMsg = pushError instanceof Error ? pushError.message : String(pushError);
      logger.error(`❌ [/commit-push] Push failed: ${pushErrorMsg}`, { branchName, runPath });
      await githubService.postComment(repo, issueNum,
        `❌ **Push failed**\n\nError: ${pushErrorMsg}\n\nBranch: \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Push failed', details: { branchName, error: pushErrorMsg } });
      return;
    }

    logger.info(`✅ [/commit-push] Successfully committed and pushed`, { branchName, commitMessage, runPath });
    await githubService.postComment(repo, issueNum,
      `✅ **Commit and push successful**\n\n- **Commit message:** \`${commitMessage}\`\n- **Branch:** \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', branchName, commitMessage, success: true } });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    logger.error(`❌ [/commit-push] Command failed: ${errorMsg}`, { runPath, repo, issueNum });
    await githubService.postComment(repo, issueNum, `❌ **Commit-push failed**\n\nError: ${errorMsg}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markFailed(workspacePath, commandKey, { message: errorMsg, details: { runPath } });
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      logger.info(`🧹 [/commit-push] Cleaning up snapshot: ${runPath}`);
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}
