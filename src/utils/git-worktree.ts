/**
 * Git worktree utility functions
 * Handles creating and managing git worktrees for concurrent workspace operations
 */

import { logger } from './logger.js';
import { execCommand, escapeShell } from './shell.js';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Sanitize branch name for git (remove invalid characters)
 * Git branch names cannot contain: spaces, special chars except - _ / .
 */
export function sanitizeBranchName(name: string): string {
  // Replace invalid characters with underscores
  // Keep: alphanumeric, -, _, /, .
  return name
    .replace(/[^a-zA-Z0-9\-_/.]/g, '_')
    .replace(/\.\./g, '_') // No consecutive dots
    .replace(/^\.|\.$/g, '_') // No leading/trailing dots
    .replace(/\/\//g, '/') // No consecutive slashes
    .replace(/^\/|\/$/g, '') // No leading/trailing slashes
    .substring(0, 250); // Git branch name limit
}

/**
 * Generate branch name for snapshot worktree
 */
export function generateSnapshotBranchName(repo: string, issueNum: number, sessionId: string): string {
  const repoSanitized = repo.replace('/', '_');
  const branchName = `opencode/snapshot/${repoSanitized}/issue${issueNum}/${sessionId.slice(0, 8)}`;
  return sanitizeBranchName(branchName);
}

/**
 * Generate branch name for agent worktree
 */
export function generateAgentBranchName(
  repoName: string,
  agentType: string,
  agentId: string,
  taskId: string,
  timestamp: number
): string {
  const branchName = `opencode/agent/${repoName}/${agentType}/${agentId.slice(-8)}/${taskId.slice(-8)}/${timestamp}`;
  return sanitizeBranchName(branchName);
}

/**
 * Generate branch name for issue-scoped worktree (one workspace per issue)
 */
export function generateIssueBranchName(repoName: string, issueNum: number, timestamp: number): string {
  const branchName = `opencode/issue/${repoName}/issue${issueNum}/${timestamp}`;
  return sanitizeBranchName(branchName);
}

/**
 * Check if a worktree path exists
 */
export async function worktreeExists(worktreePath: string): Promise<boolean> {
  try {
    await fs.access(worktreePath);
    // Check if it's actually a worktree by looking for .git file (worktrees have .git as a file, not dir)
    const gitPath = path.join(worktreePath, '.git');
    try {
      const stats = await fs.stat(gitPath);
      return stats.isFile(); // Worktrees have .git as a file pointing to the main repo
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}

/**
 * Configure git safe.directory for the workspace
 * This prevents Git security warnings when working with repositories
 * owned by different users (common in Docker environments)
 */
async function configureSafeDirectory(workspacePath: string): Promise<void> {
  try {
    // Resolve to absolute path to ensure consistency
    const absolutePath = path.resolve(workspacePath);
    
    logger.info(`🔒 Configuring git safe.directory for: ${absolutePath}`);
    await execCommand(
      `git config --global --add safe.directory ${escapeShell(absolutePath)}`
    );
    logger.info(`✅ Safe directory configured`);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // If directory is already in safe.directory list, that's fine - continue
    if (errorMessage.includes('already exists') || errorMessage.includes('duplicate')) {
      logger.info(`ℹ️  Safe directory already configured`);
    } else {
      // Log warning but don't fail - safe.directory is not critical for all operations
      logger.warn(`⚠️  Failed to configure safe.directory: ${errorMessage}`);
    }
  }
}

/**
 * Pull latest changes on the workspace root (base repo) to avoid conflicts when creating new worktrees.
 * Runs `git pull --rebase origin <current-branch>` in baseRepoPath. Non-fatal: logs warning on failure.
 */
export async function pullWorkspaceRoot(baseRepoPath: string): Promise<void> {
  try {
    const { stdout } = await execCommand(
      `git -C ${escapeShell(baseRepoPath)} rev-parse --abbrev-ref HEAD`,
      { cwd: baseRepoPath }
    );
    const branch = stdout.trim();
    if (!branch || branch === 'HEAD') {
      logger.warn('⚠️ Could not determine current branch for git pull; skipping pull on workspace root.');
      return;
    }
    logger.info(`📥 Pulling latest on workspace root (${branch}) to avoid conflicts...`);
    await execCommand(
      `git -C ${escapeShell(baseRepoPath)} pull --rebase origin ${escapeShell(branch)}`,
      { cwd: baseRepoPath }
    );
    logger.info(`✅ Workspace root updated: ${branch}`);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️ git pull on workspace root failed (non-fatal): ${msg}`);
  }
}

/**
 * Create a git worktree
 * @param baseRepoPath - Path to the main repository (config.workspacePath)
 * @param worktreePath - Path where the worktree should be created
 * @param branchName - Branch name for the worktree (will be created if doesn't exist)
 * @param baseBranch - Base branch to create from (default: current branch or 'main')
 */
export async function createWorktree(
  baseRepoPath: string,
  worktreePath: string,
  branchName: string,
  baseBranch?: string
): Promise<void> {
  try {
    // Ensure base repo exists
    await fs.access(baseRepoPath);
    
    // Check if worktree already exists
    if (await worktreeExists(worktreePath)) {
      logger.info(`📸 Worktree already exists: ${worktreePath}`);
      return;
    }

    // Check if directory exists but is not a valid worktree
    let directoryExists = false;
    try {
      await fs.access(worktreePath);
      directoryExists = true;
    } catch {
      // Directory doesn't exist, which is fine - proceed with creation
      directoryExists = false;
    }

    // If directory exists but is not a valid worktree, clean it up
    if (directoryExists) {
      logger.info(`⚠️  Directory exists but is not a valid worktree: ${worktreePath}`);
      logger.info(`🧹 Cleaning up stale directory...`);
      
      // Try to remove from git worktree list first (if registered)
      try {
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree remove --force ${escapeShell(worktreePath)}`,
          { cwd: baseRepoPath }
        );
        logger.info(`✅ Removed from git worktree list`);
      } catch (error) {
        // Not registered in git, that's okay - just remove the directory
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.info(`ℹ️  Not registered in git worktree list: ${errorMessage}`);
      }
      
      // Remove the directory
      try {
        await fs.rm(worktreePath, { recursive: true, force: true });
        logger.info(`✅ Stale directory cleaned up`);
        
        // Verify the directory is actually gone
        try {
          await fs.access(worktreePath);
          // Directory still exists after cleanup - this is a problem
          throw new Error(`Failed to remove stale directory: ${worktreePath} still exists after cleanup`);
        } catch (verifyError: unknown) {
          // If access fails, that means the directory is gone - success!
          if ((verifyError as NodeJS.ErrnoException).code !== 'ENOENT') {
            // Some other error occurred during verification
            throw verifyError;
          }
        }
      } catch (cleanupError) {
        const errorMessage = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
        logger.error(`❌ Failed to cleanup stale directory: ${errorMessage}`);
        const err = new Error(`Failed to cleanup stale directory at ${worktreePath}: ${errorMessage}`);
        (err as Error & { cause?: unknown }).cause = cleanupError;
        throw err;
      }
    }

    // Ensure parent directory exists
    const parentDir = path.dirname(worktreePath);
    await fs.mkdir(parentDir, { recursive: true });

    // Configure safe.directory before fetch
    await configureSafeDirectory(baseRepoPath);

    // Fetch and pull workspace root so new worktrees are created from latest code (avoids conflicts)
    logger.info(`📥 Fetching latest from origin...`);
    await execCommand(`git -C ${escapeShell(baseRepoPath)} fetch origin`, { cwd: baseRepoPath });
    await pullWorkspaceRoot(baseRepoPath);

    // Determine base branch (default to 'main' or 'master' or current branch)
    let actualBaseBranch = baseBranch;
    if (!actualBaseBranch) {
      try {
        const { stdout } = await execCommand(
          `git -C ${escapeShell(baseRepoPath)} rev-parse --abbrev-ref HEAD`,
          { cwd: baseRepoPath }
        );
        actualBaseBranch = stdout.trim();
      } catch {
        // Try common branch names
        try {
          await execCommand(`git -C ${escapeShell(baseRepoPath)} show-ref --verify --quiet refs/heads/main`, { cwd: baseRepoPath });
          actualBaseBranch = 'main';
        } catch {
          actualBaseBranch = 'master';
        }
      }
    }

    // Check if branch already exists
    let branchExists = false;
    try {
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} show-ref --verify --quiet refs/heads/${escapeShell(branchName)}`,
        { cwd: baseRepoPath }
      );
      branchExists = true;
    } catch {
      // Branch doesn't exist, will create it
    }

    // Create worktree with branch (with prune-and-retry on stale "missing but already registered" entry)
    const runWorktreeAdd = async (): Promise<void> => {
      if (branchExists) {
        logger.info(`📸 Creating worktree at ${worktreePath} for existing branch ${branchName}...`);
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree add ${escapeShell(worktreePath)} ${escapeShell(branchName)}`,
          { cwd: baseRepoPath }
        );
      } else {
        logger.info(`📸 Creating worktree at ${worktreePath} with new branch ${branchName} from ${actualBaseBranch}...`);
        let baseRef = actualBaseBranch;
        try {
          await execCommand(
            `git -C ${escapeShell(baseRepoPath)} show-ref --verify --quiet refs/remotes/origin/${escapeShell(actualBaseBranch)}`,
            { cwd: baseRepoPath }
          );
          baseRef = `origin/${actualBaseBranch}`;
        } catch {
          // Use local branch
        }
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree add -b ${escapeShell(branchName)} ${escapeShell(worktreePath)} ${escapeShell(baseRef)}`,
          { cwd: baseRepoPath }
        );
      }
    };
    try {
      await runWorktreeAdd();
    } catch (addError: unknown) {
      const addErrorMessage = addError instanceof Error ? addError.message : String(addError);
      if (addErrorMessage.includes('missing but already registered') || addErrorMessage.includes('already registered worktree')) {
        logger.warn(`⚠️  Stale worktree entry for ${worktreePath}, pruning and retrying...`);
        await execCommand(`git -C ${escapeShell(baseRepoPath)} worktree prune`, { cwd: baseRepoPath });
        await runWorktreeAdd();
      } else {
        throw addError;
      }
    }

    logger.info(`✅ Worktree created: ${worktreePath} (branch: ${branchName})`);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ Error creating worktree: ${errorMessage}`);
    const err = new Error(`Failed to create worktree at ${worktreePath}: ${errorMessage}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/**
 * Safety check: refuse to delete a path that looks like a real project workspace.
 * Returns true if safe to proceed, false to block deletion.
 */
async function isSafeWorktreeRemoval(worktreePath: string, baseRepoPath: string): Promise<boolean> {
  const resolved = path.resolve(worktreePath);
  const resolvedBase = path.resolve(baseRepoPath);

  // Never delete the base repo itself
  if (resolved === resolvedBase) {
    logger.error(`🛡️ SAFETY: Refusing to remove base repo as worktree: ${resolved}`);
    return false;
  }

  // Never delete root-level or very short paths
  if (resolved === '/' || resolved.split(path.sep).filter(Boolean).length < 2) {
    logger.error(`🛡️ SAFETY: Refusing to remove root-level path: ${resolved}`);
    return false;
  }

  // Check if this is a real git repo (has .git as a directory, not a file)
  // Worktrees always have .git as a file, real repos have .git as a directory
  try {
    const gitPath = path.join(resolved, '.git');
    const gitStat = await fs.stat(gitPath);
    if (gitStat.isDirectory()) {
      logger.error(`🛡️ SAFETY: Refusing to remove real git repo (has .git directory): ${resolved}`);
      return false;
    }
  } catch {
    // .git doesn't exist — could be a broken worktree, allow removal
  }

  return true;
}

/**
 * Remove known symlinks (node_modules, .cache) from a directory before recursive deletion
 * to prevent following symlinks into real shared directories.
 */
async function unlinkSymlinksInDir(dirPath: string): Promise<void> {
  const knownSymlinkDirs = ['node_modules', '.cache'];
  for (const dir of knownSymlinkDirs) {
    const target = path.join(dirPath, dir);
    try {
      const stat = await fs.lstat(target);
      if (stat.isSymbolicLink()) {
        await fs.unlink(target);
        logger.info(`🔗 Unlinked symlink before removal: ${target}`);
      }
    } catch {
      // Doesn't exist — skip
    }
  }
}

/**
 * Remove a git worktree
 * @param baseRepoPath - Path to the main repository
 * @param worktreePath - Path of the worktree to remove
 */
export async function removeWorktree(baseRepoPath: string, worktreePath: string): Promise<void> {
  try {
    // Safety check: refuse to delete project workspaces
    if (!(await isSafeWorktreeRemoval(worktreePath, baseRepoPath))) {
      logger.error(`🛡️ BLOCKED: removeWorktree refusing to delete: ${worktreePath}`);
      return;
    }

    // Check if worktree exists
    if (!(await worktreeExists(worktreePath))) {
      logger.info(`ℹ️  Worktree does not exist: ${worktreePath}`);
      return;
    }

    logger.info(`🧹 Removing worktree: ${worktreePath}`);

    // Unlink symlinks before any deletion to protect shared directories
    await unlinkSymlinksInDir(worktreePath);
    
    // Use git worktree remove (safer than manual deletion)
    try {
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} worktree remove ${escapeShell(worktreePath)}`,
        { cwd: baseRepoPath }
      );
      logger.info(`✅ Worktree removed: ${worktreePath}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isExpectedDirty = /contains modified or untracked|use --force/i.test(errorMessage);
      if (isExpectedDirty) {
        logger.info(`ℹ️  Snapshot worktree had local changes, removing with --force (expected for cleanup)`);
      } else {
        logger.warn(`⚠️  git worktree remove failed: ${errorMessage}, trying force remove...`);
      }

      // Try force remove
      try {
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree remove --force ${escapeShell(worktreePath)}`,
          { cwd: baseRepoPath }
        );
        logger.info(`✅ Worktree force removed: ${worktreePath}`);
      } catch (forceError: unknown) {
        const forceErrorMessage = forceError instanceof Error ? forceError.message : String(forceError);
        logger.warn(`⚠️  Force remove also failed: ${forceErrorMessage}, falling back to manual deletion...`);
        
        // Fallback: manual deletion (symlinks already unlinked above)
        await fs.rm(worktreePath, { recursive: true, force: true });
        logger.info(`✅ Worktree directory manually deleted: ${worktreePath}`);
      }
    }

    // Prune stale worktree metadata
    try {
      await execCommand(`git -C ${escapeShell(baseRepoPath)} worktree prune`, { cwd: baseRepoPath });
    } catch {
      // Prune failure is not critical
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ Error removing worktree: ${errorMessage}`);
    // Don't throw - cleanup failures shouldn't break the flow
  }
}

/**
 * Create a git worktree directly on a remote branch
 * This is more efficient than creating on base branch then checking out
 * @param baseRepoPath - Path to the main repository
 * @param worktreePath - Path where the worktree should be created
 * @param remoteBranch - Remote branch to checkout (e.g., 'origin/feature-branch')
 * @param localBranchName - Optional local branch name (defaults to remote branch name without origin/)
 */
export async function createWorktreeOnRemoteBranch(
  baseRepoPath: string,
  worktreePath: string,
  remoteBranch: string,
  localBranchName?: string
): Promise<void> {
  try {
    // Ensure base repo exists
    await fs.access(baseRepoPath);
    
    // Check if worktree already exists
    if (await worktreeExists(worktreePath)) {
      logger.info(`📸 Worktree already exists: ${worktreePath}`);
      return;
    }

    // Ensure parent directory exists
    const parentDir = path.dirname(worktreePath);
    await fs.mkdir(parentDir, { recursive: true });

    // Configure safe.directory before fetch
    await configureSafeDirectory(baseRepoPath);

    // Fetch the remote branch first
    logger.info(`📥 Fetching remote branch: ${remoteBranch}...`);
    const remoteParts = remoteBranch.split('/');
    const remoteName = remoteParts[0] || 'origin';
    const branchName = remoteParts.slice(1).join('/');
    
    try {
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} fetch ${escapeShell(remoteName)} ${escapeShell(branchName)}`,
        { cwd: baseRepoPath }
      );
    } catch (fetchError: unknown) {
      const errorMessage = fetchError instanceof Error ? fetchError.message : String(fetchError);
      
      // If permission error, try to fix permissions and retry
      if (errorMessage.includes('insufficient permission') || 
          errorMessage.includes('permission denied') ||
          errorMessage.includes('failed to write object')) {
        logger.warn(`⚠️  Permission error during fetch, attempting to fix permissions...`);
        
        try {
          // Try to fix permissions on .git/objects
          const gitDir = path.join(baseRepoPath, '.git');
          const objectsDir = path.join(gitDir, 'objects');
          
          await execCommand(`chmod -R u+w ${escapeShell(objectsDir)}`, { cwd: baseRepoPath });
          logger.info(`✅ Fixed permissions, retrying fetch...`);
          
          // Retry the fetch
          await execCommand(
            `git -C ${escapeShell(baseRepoPath)} fetch ${escapeShell(remoteName)} ${escapeShell(branchName)}`,
            { cwd: baseRepoPath }
          );
        } catch {
          // If fixing permissions also fails, try with 777
          try {
            const objectsDir = path.join(baseRepoPath, '.git', 'objects');
            await execCommand(`chmod -R 777 ${escapeShell(objectsDir)}`, { cwd: baseRepoPath });
            logger.info(`✅ Fixed permissions (777), retrying fetch...`);
            
            // Retry the fetch
            await execCommand(
              `git -C ${escapeShell(baseRepoPath)} fetch ${escapeShell(remoteName)} ${escapeShell(branchName)}`,
              { cwd: baseRepoPath }
            );
          } catch (retryError) {
            // If retry also fails, throw the original error
            logger.error(`❌ Failed to fix permissions and retry: ${retryError instanceof Error ? retryError.message : String(retryError)}`);
            throw fetchError;
          }
        }
      } else {
        // Not a permission error, re-throw
        throw fetchError;
      }
    }

    // Use provided local branch name or derive from remote
    const actualLocalBranchName = localBranchName || branchName;

    // Check if local branch already exists (same pattern as createWorktree)
    let branchExists = false;
    try {
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} show-ref --verify --quiet refs/heads/${escapeShell(actualLocalBranchName)}`,
        { cwd: baseRepoPath }
      );
      branchExists = true;
      logger.info(`ℹ️  Local branch ${actualLocalBranchName} already exists`);
    } catch {
      // Branch doesn't exist, will create it
      branchExists = false;
    }

    // Create worktree with branch
    try {
      if (branchExists) {
        // Branch exists, just add worktree pointing to it (without -b)
        logger.info(`📸 Creating worktree at ${worktreePath} for existing branch ${actualLocalBranchName}...`);
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree add ${escapeShell(worktreePath)} ${escapeShell(actualLocalBranchName)}`,
          { cwd: baseRepoPath }
        );
        logger.info(`✅ Worktree created for existing branch ${actualLocalBranchName}`);
      } else {
        // Create new branch and worktree
        logger.info(`📸 Creating worktree at ${worktreePath} on remote branch ${remoteBranch} with new branch ${actualLocalBranchName}...`);
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree add -b ${escapeShell(actualLocalBranchName)} ${escapeShell(worktreePath)} ${escapeShell(remoteBranch)}`,
          { cwd: baseRepoPath }
        );
        logger.info(`✅ Worktree created directly on ${remoteBranch}`);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // If path is missing but already registered (stale worktree entry), prune and retry
      if (errorMessage.includes('missing but already registered') || errorMessage.includes('already registered worktree')) {
        logger.warn(`⚠️  Stale worktree entry for ${worktreePath}, pruning and retrying...`);
        await execCommand(`git -C ${escapeShell(baseRepoPath)} worktree prune`, { cwd: baseRepoPath });
        try {
          if (branchExists) {
            await execCommand(
              `git -C ${escapeShell(baseRepoPath)} worktree add ${escapeShell(worktreePath)} ${escapeShell(actualLocalBranchName)}`,
              { cwd: baseRepoPath }
            );
          } else {
            await execCommand(
              `git -C ${escapeShell(baseRepoPath)} worktree add -b ${escapeShell(actualLocalBranchName)} ${escapeShell(worktreePath)} ${escapeShell(remoteBranch)}`,
              { cwd: baseRepoPath }
            );
          }
          logger.info(`✅ Worktree created after prune`);
          return;
        } catch (retryError: unknown) {
          const retryErrorMessage = retryError instanceof Error ? retryError.message : String(retryError);
          logger.error(`❌ Failed to create worktree after prune: ${retryErrorMessage}`);
          throw retryError;
        }
      }
      
      // If branch already exists error (race condition), try without -b
      if (errorMessage.includes('already exists') && !branchExists) {
        logger.warn(`⚠️  Branch ${actualLocalBranchName} already exists (race condition), trying to use existing branch...`);
        try {
          await execCommand(
            `git -C ${escapeShell(baseRepoPath)} worktree add ${escapeShell(worktreePath)} ${escapeShell(actualLocalBranchName)}`,
            { cwd: baseRepoPath }
          );
          logger.info(`✅ Worktree created using existing branch ${actualLocalBranchName}`);
          return;
        } catch (retryError: unknown) {
          const retryErrorMessage = retryError instanceof Error ? retryError.message : String(retryError);
          logger.error(`❌ Failed to use existing branch: ${retryErrorMessage}`);
          throw retryError;
        }
      }
      
      // If branch is already checked out, throw to allow fallback
      if (
        errorMessage.includes('already checked out') ||
        errorMessage.includes('branch.*is already checked out') ||
        errorMessage.includes('is already checked out')
      ) {
        logger.warn(`⚠️  Branch ${actualLocalBranchName} is already checked out in another worktree`);
        const err = new Error(`BRANCH_ALREADY_CHECKED_OUT: ${errorMessage}`);
        (err as Error & { cause?: unknown }).cause = error;
        throw err;
      }

      // Re-throw other errors
      throw error;
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ Error creating worktree on remote branch: ${errorMessage}`);
    throw error;
  }
}

/**
 * List all worktrees for a repository
 */
export async function listWorktrees(baseRepoPath: string): Promise<Array<{ path: string; branch: string }>> {
  try {
    const { stdout } = await execCommand(
      `git -C ${escapeShell(baseRepoPath)} worktree list --porcelain`,
      { cwd: baseRepoPath }
    );
    
    const worktrees: Array<{ path: string; branch: string }> = [];
    const lines = stdout.split('\n');
    let currentWorktree: { path?: string; branch?: string } = {};
    
    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        if (currentWorktree.path && currentWorktree.branch) {
          worktrees.push({ path: currentWorktree.path, branch: currentWorktree.branch });
        }
        currentWorktree = { path: line.substring(9).trim() };
      } else if (line.startsWith('HEAD ')) {
        currentWorktree.branch = line.substring(5).trim();
      }
    }
    
    if (currentWorktree.path && currentWorktree.branch) {
      worktrees.push({ path: currentWorktree.path, branch: currentWorktree.branch });
    }
    
    return worktrees;
  } catch (error: unknown) {
    logger.warn(`⚠️  Error listing worktrees: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}
