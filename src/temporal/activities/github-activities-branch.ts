/**
 * GitHub Activities: Branch prep (in-place, no worktree creation)
 */

import { logger } from '../../utils/logger.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Prepare PR branch in-place (no worktree creation).
 *
 * Strategy:
 *   1. Get the PR branch name from GitHub.
 *   2. Fetch latest from origin (on the root repo).
 *   3. Look for an existing worktree that already has the PR branch checked out.
 *      - If found → use that worktree path, reset it to origin.
 *   4. If no worktree found → fall back to the root repo (checkout + reset).
 *   5. Always `git reset --hard origin/<branch>` + `git clean -fd` so the
 *      workspace is a clean copy of the remote branch.
 *
 * Used by /fix-pr to avoid worktree conflicts.
 */
export async function preparePRBranchInPlaceActivity(
  repo: string,
  prNumber: number,
  workspacePath: string
): Promise<{ workspacePath: string; branchName: string }> {
  logger.info(`🔨 [Activity] Preparing PR branch in-place`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  logger.info(`   Workspace: ${workspacePath}`);

  try {
    const { execCommand, escapeShell } = await import('../../utils/shell.js');
    const { promises: fs } = await import('fs');
    const rootRepoPath = mapWorkspacePath(workspacePath);

    // 1. Get PR branch name
    const { stdout: prInfoJson } = await execCommand(
      `gh pr view ${prNumber} --repo ${repo} --json headRefName`
    );
    const prInfo = JSON.parse(prInfoJson);
    const branchName = prInfo.headRefName;
    logger.info(`📋 PR branch: ${branchName}`);

    // 2. Fetch latest from origin (on root repo so all worktrees see it)
    logger.info(`📥 Fetching latest from origin...`);
    await execCommand(
      `cd ${escapeShell(rootRepoPath)} && git fetch origin ${escapeShell(branchName)}`
    );

    // 3. Find an existing worktree that has the PR branch checked out
    let targetPath: string | null = null;

    try {
      const { stdout: worktreeListRaw } = await execCommand(
        `cd ${escapeShell(rootRepoPath)} && git worktree list --porcelain`
      );

      const worktreePaths: string[] = [];
      for (const line of worktreeListRaw.split('\n')) {
        if (line.startsWith('worktree ')) {
          worktreePaths.push(line.substring(9).trim());
        }
      }

      logger.info(`🔍 Scanning ${worktreePaths.length} worktrees for branch ${branchName}`);

      for (const wtPath of worktreePaths) {
        if (wtPath === rootRepoPath) continue;

        try {
          await fs.access(wtPath);
          const files = await fs.readdir(wtPath);
          if (files.length === 0) continue;

          const { stdout: wtBranchRaw } = await execCommand(
            `git -C ${escapeShell(wtPath)} rev-parse --abbrev-ref HEAD`
          );
          const wtBranch = wtBranchRaw.trim();

          if (wtBranch === branchName) {
            logger.info(`✅ Found existing worktree with PR branch: ${wtPath}`);
            targetPath = wtPath;
            break;
          }
        } catch {
          continue;
        }
      }
    } catch (listErr) {
      logger.warn(`⚠️ Could not list worktrees: ${listErr instanceof Error ? listErr.message : String(listErr)}`);
    }

    // 4. If no worktree found, fall back to root repo
    if (!targetPath) {
      logger.info(`ℹ️ No worktree found for branch ${branchName}, using root repo: ${rootRepoPath}`);
      targetPath = rootRepoPath;

      const { stdout: currentBranchRaw } = await execCommand(
        `cd ${escapeShell(targetPath)} && git rev-parse --abbrev-ref HEAD`
      );
      const currentBranch = currentBranchRaw.trim();

      if (currentBranch !== branchName) {
        logger.info(`🔀 Switching root repo from ${currentBranch} to ${branchName}`);

        let branchExistsLocally = false;
        try {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git show-ref --verify --quiet refs/heads/${escapeShell(branchName)}`
          );
          branchExistsLocally = true;
        } catch {
          branchExistsLocally = false;
        }

        if (branchExistsLocally) {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git checkout -f ${escapeShell(branchName)}`
          );
          logger.info(`✅ Checked out existing local branch: ${branchName}`);
        } else {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git checkout -b ${escapeShell(branchName)} origin/${escapeShell(branchName)}`
          );
          logger.info(`✅ Created and checked out new branch: ${branchName}`);
        }
      } else {
        logger.info(`✅ Root repo already on branch ${branchName}`);
      }
    }

    // 5. Hard reset to origin
    logger.info(`📥 Resetting ${branchName} to match origin in ${targetPath}...`);
    await execCommand(
      `cd ${escapeShell(targetPath)} && git reset --hard origin/${escapeShell(branchName)}`
    );

    // 6. Clean untracked files
    await execCommand(
      `cd ${escapeShell(targetPath)} && git clean -fd`
    );
    logger.info(`✅ Branch ${branchName} is clean and matches origin`);

    logger.info(`✅ [Activity] PR branch ${branchName} ready at ${targetPath}`);
    return { workspacePath: targetPath, branchName };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to prepare PR branch in-place`);
    logger.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to prepare PR branch in-place: ${errorMessage}`);
  }
}
