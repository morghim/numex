/**
 * GitHub Activities: Commit and push
 */

import { logger } from '../../utils/logger.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Commit and push changes with conflict handling
 * Pulls --rebase before push, retries on conflict.
 * Used by /fix-pr for in-place workspace.
 */
export async function commitAndPushFixChangesActivity(
  workspacePath: string,
  commitMessage: string,
  branchName: string
): Promise<{ committed: boolean; pushed: boolean; commitMessage?: string; branch?: string }> {
  const actualWorkspacePath = mapWorkspacePath(workspacePath);
  const { execCommand, escapeShell } = await import('../../utils/shell.js');
  const { githubService } = await import('../../services/github.js');

  try {
    logger.info('💾 [Activity] Committing and pushing fix changes (with conflict handling)', {
      workspacePath: actualWorkspacePath,
      branchName,
    });

    const hasChanges = await githubService.hasUncommittedChanges(actualWorkspacePath);
    if (!hasChanges) {
      logger.info('ℹ️  [Activity] No uncommitted changes to commit');
      return { committed: false, pushed: false };
    }

    await (githubService as unknown as { ensureGitUserConfig(): Promise<void> }).ensureGitUserConfig();

    logger.info('📋 [Activity] Staging all changes...');
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git add -A`);

    const statusAfterStage = await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️  [Activity] No changes to commit after staging');
      return { committed: false, pushed: false };
    }

    logger.info(`💾 [Activity] Committing changes: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    logger.info(`📥 [Activity] Pulling --rebase before push on ${branchName}...`);
    try {
      await execCommand(
        `cd ${escapeShell(actualWorkspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`
      );
    } catch (rebaseErr: unknown) {
      const msg = rebaseErr instanceof Error ? rebaseErr.message : String(rebaseErr);
      logger.warn(`⚠️ [Activity] Rebase failed, aborting rebase and trying merge: ${msg}`);
      try {
        await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git rebase --abort`);
      } catch {
        // No rebase in progress — fine
      }
      try {
        await execCommand(
          `cd ${escapeShell(actualWorkspacePath)} && git pull origin ${escapeShell(branchName)}`
        );
      } catch {
        logger.warn(`⚠️ [Activity] Merge pull also failed, will try push anyway`);
      }
    }

    logger.info(`📤 [Activity] Pushing changes to branch: ${branchName}`);
    try {
      await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git push origin ${escapeShell(branchName)}`);
      logger.info('✅ [Activity] Successfully committed and pushed fix changes');
      return { committed: true, pushed: true, commitMessage, branch: branchName };
    } catch (pushErr: unknown) {
      const msg = pushErr instanceof Error ? pushErr.message : String(pushErr);
      logger.warn(`⚠️ [Activity] Push failed, retrying with pull --rebase: ${msg}`);

      try {
        await execCommand(
          `cd ${escapeShell(actualWorkspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`
        );
        await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git push origin ${escapeShell(branchName)}`);
        logger.info('✅ [Activity] Successfully pushed on retry');
        return { committed: true, pushed: true, commitMessage, branch: branchName };
      } catch (retryErr: unknown) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        logger.warn(`⚠️ [Activity] Push retry also failed: ${retryMsg}`);
        return { committed: true, pushed: false, commitMessage, branch: branchName };
      }
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('❌ [Activity] Failed to commit and push fix changes', {
      workspacePath: actualWorkspacePath,
      error: errorMessage,
    });
    throw new Error(`Failed to commit and push fix changes: ${errorMessage}`);
  }
}

/**
 * Commit and push changes for a completed todo
 */
export async function commitAndPushTodoChangesActivity(
  workspacePath: string,
  todoTitle: string,
  taskId?: string,
  githubIssueNumber?: number
): Promise<{ committed: boolean; pushed: boolean; commitMessage?: string; branch?: string }> {
  const { execCommand, escapeShell } = await import('../../utils/shell.js');
  const { githubService } = await import('../../services/github.js');

  try {
    logger.info('💾 [Activity] Committing and pushing todo changes', {
      workspacePath,
      todoTitle,
      taskId,
      githubIssueNumber,
    });

    const hasChanges = await githubService.hasUncommittedChanges(workspacePath);
    if (!hasChanges) {
      logger.info('ℹ️  [Activity] No uncommitted changes to commit');
      return { committed: false, pushed: false };
    }

    await (githubService as unknown as { ensureGitUserConfig(): Promise<void> }).ensureGitUserConfig();

    let currentBranch: string;
    try {
      const branchResult = await execCommand(`cd ${escapeShell(workspacePath)} && git rev-parse --abbrev-ref HEAD`);
      currentBranch = branchResult.stdout.trim();
    } catch (error: unknown) {
      logger.warn(`⚠️  [Activity] Could not get current branch: ${(error as Error).message}`);
      return { committed: false, pushed: false };
    }

    logger.info('📋 [Activity] Staging all changes...');
    await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);

    const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️  [Activity] No changes to commit after staging');
      return { committed: false, pushed: false };
    }

    const { buildSmartCommitMessage } = await import('../../utils/pr-commit-builder.js');
    const commitMessage = buildSmartCommitMessage({
      taskTitle: todoTitle,
      issue: githubIssueNumber ? { number: githubIssueNumber, title: todoTitle } : undefined,
    });

    logger.info(`💾 [Activity] Committing changes: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(workspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    logger.info(`📤 [Activity] Pushing changes to branch: ${currentBranch}`);
    try {
      await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${escapeShell(currentBranch)}`);
      logger.info('✅ [Activity] Successfully committed and pushed changes');
      return {
        committed: true,
        pushed: true,
        commitMessage,
        branch: currentBranch,
      };
    } catch (pushError: unknown) {
      logger.warn(`⚠️  [Activity] Commit succeeded but push failed: ${(pushError as Error).message}`);
      return {
        committed: true,
        pushed: false,
        commitMessage,
        branch: currentBranch,
      };
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('❌ [Activity] Failed to commit and push todo changes', {
      workspacePath,
      todoTitle,
      error: errorMessage,
    });
    throw new Error(`Failed to commit and push todo changes: ${errorMessage}`);
  }
}
