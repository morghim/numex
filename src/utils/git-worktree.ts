/**
 * Git worktree utility functions
 * Handles creating and managing git worktrees for concurrent workspace operations
 */

import { execCommand, escapeShell } from './shell';
import { promises as fs } from 'fs';
import path from 'path';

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
      console.log(`📸 Worktree already exists: ${worktreePath}`);
      return;
    }

    // Ensure parent directory exists
    const parentDir = path.dirname(worktreePath);
    await fs.mkdir(parentDir, { recursive: true });

    // Fetch latest from origin to ensure we have the base branch
    console.log(`📥 Fetching latest from origin...`);
    await execCommand(`git -C ${escapeShell(baseRepoPath)} fetch origin`, { cwd: baseRepoPath });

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

    // Create worktree with branch
    if (branchExists) {
      // Branch exists, just add worktree pointing to it
      console.log(`📸 Creating worktree at ${worktreePath} for existing branch ${branchName}...`);
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} worktree add ${escapeShell(worktreePath)} ${escapeShell(branchName)}`,
        { cwd: baseRepoPath }
      );
    } else {
      // Create new branch and worktree
      console.log(`📸 Creating worktree at ${worktreePath} with new branch ${branchName} from ${actualBaseBranch}...`);
      
      // Try to use origin/baseBranch if it exists, otherwise use local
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

    console.log(`✅ Worktree created: ${worktreePath} (branch: ${branchName})`);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ Error creating worktree: ${errorMessage}`);
    throw new Error(`Failed to create worktree at ${worktreePath}: ${errorMessage}`);
  }
}

/**
 * Remove a git worktree
 * @param baseRepoPath - Path to the main repository
 * @param worktreePath - Path of the worktree to remove
 */
export async function removeWorktree(baseRepoPath: string, worktreePath: string): Promise<void> {
  try {
    // Check if worktree exists
    if (!(await worktreeExists(worktreePath))) {
      console.log(`ℹ️  Worktree does not exist: ${worktreePath}`);
      return;
    }

    console.log(`🧹 Removing worktree: ${worktreePath}`);
    
    // Use git worktree remove (safer than manual deletion)
    try {
      await execCommand(
        `git -C ${escapeShell(baseRepoPath)} worktree remove ${escapeShell(worktreePath)}`,
        { cwd: baseRepoPath }
      );
      console.log(`✅ Worktree removed: ${worktreePath}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  git worktree remove failed: ${errorMessage}, trying force remove...`);
      
      // Try force remove
      try {
        await execCommand(
          `git -C ${escapeShell(baseRepoPath)} worktree remove --force ${escapeShell(worktreePath)}`,
          { cwd: baseRepoPath }
        );
        console.log(`✅ Worktree force removed: ${worktreePath}`);
      } catch (forceError: unknown) {
        const forceErrorMessage = forceError instanceof Error ? forceError.message : String(forceError);
        console.warn(`⚠️  Force remove also failed: ${forceErrorMessage}, falling back to manual deletion...`);
        
        // Fallback: manual deletion
        await fs.rm(worktreePath, { recursive: true, force: true });
        console.log(`✅ Worktree directory manually deleted: ${worktreePath}`);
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
    console.error(`❌ Error removing worktree: ${errorMessage}`);
    // Don't throw - cleanup failures shouldn't break the flow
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
    console.warn(`⚠️  Error listing worktrees: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}
