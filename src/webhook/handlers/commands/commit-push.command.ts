/**
 * /commit-push command handler
 */

import { container } from '../../../container.js';
import { config } from '../../../config/index.js';
import { execCommand, escapeShell } from '../../../utils/shell.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, commandRunComment } from '../../utils/webhook.helpers.js';
import { getPRAndLinkedIssue } from '../../utils/pr-linked-issue.js';
import { buildGitRemoteUrl } from '../../../services/github.js';
import type { CmdContext } from './types.js';

export async function handleCommitPushCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey } = ctx;
  const githubService = container.github;
  const sessionManager = container.sessionManager;
  const commandRunService = container.commandRunService;

  logger.info('📝 [/commit-push] Command started', { repo, issueNum, isPR, workspacePath });

  const commitMessage = stripMentionAndCommand(comment?.body || '').trim();

  if (!commitMessage) {
    logger.warn('⚠️ [/commit-push] No commit message provided');
    await githubService.postComment(repo, issueNum,
      commandRunComment('⚠️ **Commit message required**\n\nPlease provide a commit message after the command:\n`@numrh-saas /commit-push Your commit message here`')
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_commit_message' } });
    return;
  }

  logger.info('📝 [/commit-push] Commit message:', commitMessage);

  let runPath = workspacePath;

  if (isPR) {
    logger.info(`📝 [/commit-push] PR mode — resolving workspace for PR #${issueNum}`);
    const { linkedIssueNumber } = await getPRAndLinkedIssue(repo, issueNum);
    logger.info(`📝 [/commit-push] Linked issue: ${linkedIssueNumber ?? 'none'}`);

    if (linkedIssueNumber) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssueNumber);
      if (sessionInfo?.snapshotWorkspacePath) {
        runPath = sessionInfo.snapshotWorkspacePath;
        logger.info(`📝 [/commit-push] Using session snapshot workspace: ${runPath}`);
      }
    }
    // No session: use workspacePath so we commit/push from the workspace that has the changes
    // (creating a new PR snapshot would be a fresh worktree with no uncommitted changes)
    if (runPath === workspacePath) {
      logger.info(`📝 [/commit-push] No session snapshot — using workspace path for PR: ${runPath}`);
    }
  } else {
    logger.info(`📝 [/commit-push] Issue mode — resolving workspace for issue #${issueNum}`);
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      runPath = sessionInfo.snapshotWorkspacePath;
      logger.info(`📝 [/commit-push] Using session snapshot workspace: ${runPath}`);
    } else {
      // No session: use workspacePath so we commit/push from the workspace that has the changes
      // (resolveSnapshotWorkspaceForIssue would create a new temp snapshot with no uncommitted changes)
      runPath = workspacePath;
      logger.info(`📝 [/commit-push] No session found — using workspace path: ${runPath}`);
    }
  }

  logger.info(`📝 [/commit-push] Final runPath: ${runPath}`);

  try {
    try { await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --git-dir > /dev/null 2>&1`); } catch {
      logger.error(`❌ [/commit-push] Not a git repository: ${runPath}`);
      await githubService.postComment(repo, issueNum, commandRunComment(`❌ **Not a git repository**\n\nThe workspace path is not a git repository: \`${runPath}\``));
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Not a git repository', details: { runPath } });
      return;
    }

    const statusResult = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusResult.stdout.trim()) {
      logger.info('ℹ️ [/commit-push] No uncommitted changes found');
      await githubService.postComment(repo, issueNum, commandRunComment('ℹ️ **No changes to commit**\n\nThere are no uncommitted changes in the workspace.'));
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes' } });
      return;
    }

    logger.info('📋 [/commit-push] Staging all changes...');
    await execCommand(`cd ${escapeShell(runPath)} && git add -A`);
    const statusAfterStage = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️ [/commit-push] No changes after staging');
      await githubService.postComment(repo, issueNum, commandRunComment('ℹ️ **No changes to commit**\n\nNo changes were staged for commit.'));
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
        commandRunComment(`❌ **Push failed**\n\nError: ${pushErrorMsg}\n\nBranch: \`${branchName}\``)
      );
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Push failed', details: { branchName, error: pushErrorMsg } });
      return;
    }

    logger.info(`✅ [/commit-push] Successfully committed and pushed`, { branchName, commitMessage, runPath });
    await githubService.postComment(repo, issueNum,
      commandRunComment(`✅ **Commit and push successful**\n\n- **Commit message:** \`${commitMessage}\`\n- **Branch:** \`${branchName}\``)
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', branchName, commitMessage, success: true } });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    logger.error(`❌ [/commit-push] Command failed: ${errorMsg}`, { runPath, repo, issueNum });
    await githubService.postComment(repo, issueNum, commandRunComment(`❌ **Commit-push failed**\n\nError: ${errorMsg}`));
    await commandRunService.markFailed(workspacePath, commandKey, { message: errorMsg, details: { runPath } });
  }
}
