/**
 * Workspace snapshot service
 * Handles creating and managing snapshot workspaces using git worktrees
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { execCommand } from '../utils/shell.js';
import { getSnapshotPath } from '../utils/paths.js';
import { config } from '../config/index.js';
import {
  createWorktree,
  removeWorktree,
  generateSnapshotBranchName,
  worktreeExists,
} from '../utils/git-worktree.js';

export class WorkspaceSnapshotService {
  private snapshotsDir: string;
  private workspacePath: string;

  constructor(snapshotsDir?: string, workspacePath?: string) {
    this.snapshotsDir = snapshotsDir || config.snapshotsDir;
    this.workspacePath = workspacePath || config.workspacePath;
  }

  /**
   * Create a temporary snapshot workspace (before we have session ID)
   * Returns path that can be renamed later with session ID
   * Uses git worktree for efficient concurrent workspace management
   */
  async createTempSnapshot(repo: string, issueNum: number): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      // Create temp snapshot with timestamp
      const tempId = `temp_${Date.now()}`;
      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, tempId);

      // Check if worktree already exists
      if (await worktreeExists(snapshotPath)) {
        console.log(`📸 Snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      console.log(`📸 Creating snapshot worktree at: ${snapshotPath}`);
      console.log(`📸 Base repository: ${this.workspacePath}`);

      // Generate branch name for this snapshot
      const branchName = generateSnapshotBranchName(repo, issueNum, tempId);

      // Create worktree using git worktree
      await createWorktree(this.workspacePath, snapshotPath, branchName);

      // Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      console.log(`✅ Snapshot worktree verified: ${files.length} items`);
      console.log(`✅ Worktree branch: ${branchName}`);

      console.log(`✅ Temporary snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      console.error('❌ Error creating temporary snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Rename snapshot workspace to include session ID
   * For worktrees, we need to create a new worktree at the new path and remove the old one
   */
  async renameSnapshot(oldPath: string, repo: string, issueNum: number, sessionId: string): Promise<string> {
    try {
      const newPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, sessionId);
      
      // Check if new path already exists
      if (await worktreeExists(newPath)) {
        console.log(`📸 Snapshot already exists at target: ${newPath}`);
        // Remove old temp snapshot worktree
        await removeWorktree(this.workspacePath, oldPath);
        return newPath;
      }

      // For worktrees, we can't just rename - we need to create a new worktree
      // First, get the branch name from the old worktree (if it exists)
      let branchName: string | undefined;
      if (await worktreeExists(oldPath)) {
        try {
          // Try to get the current branch from the old worktree
          const { stdout } = await execCommand(`git -C ${oldPath} rev-parse --abbrev-ref HEAD`);
          branchName = stdout.trim();
        } catch {
          // If we can't get branch, generate new one
          branchName = generateSnapshotBranchName(repo, issueNum, sessionId);
        }
      } else {
        branchName = generateSnapshotBranchName(repo, issueNum, sessionId);
      }

      console.log(`🔄 Moving snapshot worktree: ${oldPath} → ${newPath}`);
      
      // Create new worktree at the new path
      const newBranchName = generateSnapshotBranchName(repo, issueNum, sessionId);
      await createWorktree(this.workspacePath, newPath, newBranchName);

      // Copy any uncommitted changes from old worktree to new (if needed)
      // Note: This is a simplified approach - in practice, you might want to stash/commit first
      try {
        const { stdout: status } = await execCommand(`git -C ${oldPath} status --porcelain`);
        if (status.trim()) {
          console.log(`⚠️  Old worktree has uncommitted changes - they will be lost`);
          console.log(`   Consider committing changes before renaming snapshots`);
        }
      } catch {
        // Ignore status check errors
      }

      // Link shared directories to new worktree
      await this.linkSharedDirs(newPath);

      // Remove old worktree
      await removeWorktree(this.workspacePath, oldPath);

      console.log(`✅ Snapshot worktree moved to: ${newPath}`);
      return newPath;
    } catch (e) {
      console.error('❌ Error renaming snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Create a snapshot workspace (git worktree) for a session
   * This ensures the original repo is not modified
   * Uses git worktree for efficient concurrent workspace management
   */
  async createSnapshot(repo: string, issueNum: number, sessionId: string): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, sessionId);

      // Check if worktree already exists
      if (await worktreeExists(snapshotPath)) {
        console.log(`📸 Snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      console.log(`📸 Creating snapshot worktree at: ${snapshotPath}`);
      console.log(`📸 Base repository: ${this.workspacePath}`);

      // Generate branch name for this snapshot
      const branchName = generateSnapshotBranchName(repo, issueNum, sessionId);

      // Create worktree using git worktree
      await createWorktree(this.workspacePath, snapshotPath, branchName);

      // Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      console.log(`✅ Snapshot worktree verified: ${files.length} items`);
      console.log(`✅ Worktree branch: ${branchName}`);

      console.log(`✅ Snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      console.error('❌ Error creating snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Clean up snapshot workspace (optional - can be called when session is done)
   * Uses git worktree remove for proper cleanup
   */
  async cleanup(snapshotPath: string): Promise<void> {
    try {
      console.log(`🧹 Cleaning up snapshot workspace: ${snapshotPath}`);
      
      // Use git worktree remove for proper cleanup
      await removeWorktree(this.workspacePath, snapshotPath);
      
      console.log(`✅ Snapshot workspace cleaned up: ${snapshotPath}`);
    } catch (e) {
      console.error('❌ Error cleaning up snapshot workspace:', e);
      // Don't throw - cleanup failures shouldn't break the flow
    }
  }

  /**
   * Create a PR snapshot workspace optimized for PR checkout
   * Tries to create worktree directly on PR branch (most efficient)
   * Falls back to base branch + checkout if PR branch is already checked out
   */
  async createPRSnapshot(
    repo: string,
    prNumber: number,
    prBranchName: string,
    prRemote: string = 'origin'
  ): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      // Create temp snapshot with timestamp
      const tempId = `temp_${Date.now()}`;
      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, prNumber, tempId);

      // Check if worktree already exists
      if (await worktreeExists(snapshotPath)) {
        console.log(`📸 PR snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      console.log(`📸 Creating optimized PR snapshot worktree at: ${snapshotPath}`);
      console.log(`📸 PR branch: ${prBranchName} from ${prRemote}`);

      // Import optimized function
      const { createWorktreeOnRemoteBranch } = await import('../utils/git-worktree.js');
      const { execCommand, escapeShell } = await import('../utils/shell.js');

      // Try to create worktree directly on PR branch (OPTIMIZED PATH)
      try {
        const remoteBranch = `${prRemote}/${prBranchName}`;
        await createWorktreeOnRemoteBranch(
          this.workspacePath,
          snapshotPath,
          remoteBranch,
          prBranchName
        );
        console.log(`✅ Worktree created directly on PR branch: ${prBranchName}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        // If branch is already checked out, fall back to base branch + checkout
        if (errorMessage.includes('BRANCH_ALREADY_CHECKED_OUT') || 
            errorMessage.includes('already checked out')) {
          console.warn(`⚠️  PR branch ${prBranchName} already checked out, using fallback method...`);
          
          // Fallback: Create on base branch, then checkout PR branch
          const branchName = generateSnapshotBranchName(repo, prNumber, tempId);
          await createWorktree(this.workspacePath, snapshotPath, branchName);
          
          // Fetch and checkout PR branch
          await execCommand(
            `cd ${escapeShell(snapshotPath)} && git fetch ${escapeShell(prRemote)} ${escapeShell(prBranchName)}`
          );
          
          try {
            await execCommand(
              `cd ${escapeShell(snapshotPath)} && git checkout ${escapeShell(prBranchName)}`
            );
          } catch {
            // Create tracking branch if it doesn't exist locally
            await execCommand(
              `cd ${escapeShell(snapshotPath)} && git checkout -b ${escapeShell(prBranchName)} ${escapeShell(prRemote)}/${escapeShell(prBranchName)}`
            );
          }
          
          console.log(`✅ Fallback: Worktree created on base branch, then checked out PR branch`);
        } else {
          // Re-throw other errors
          throw error;
        }
      }

      // Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: PR snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      console.log(`✅ PR snapshot worktree verified: ${files.length} items`);

      console.log(`✅ Optimized PR snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      console.error('❌ Error creating PR snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Verify workspace path exists
   */
  async verifyWorkspacePath(): Promise<boolean> {
    try {
      await fs.access(this.workspacePath);
      return true;
    } catch {
      return false;
    }
  }

  private async linkSharedDirs(snapshotPath: string): Promise<void> {
    const sharedDirs = ['node_modules', '.cache'];

    for (const dir of sharedDirs) {
      const source = join(this.workspacePath, dir);
      const destination = join(snapshotPath, dir);
      try {
        await fs.access(source);
      } catch {
        continue;
      }
      try {
        await fs.lstat(destination);
        continue;
      } catch {
        // Destination does not exist; create symlink
      }
      try {
        await fs.symlink(source, destination, 'dir');
        console.log(`🔗 Linked ${dir} → ${source}`);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`⚠️ Could not link ${dir}: ${message}`);
      }
    }

    const opencodeSource = join(this.workspacePath, '.opencode');
    const opencodeDestination = join(snapshotPath, '.opencode');
    try {
      await fs.access(opencodeSource);
      await fs.mkdir(opencodeDestination, { recursive: true });
      const entries = await fs.readdir(opencodeSource, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'snapshots') continue;
        const source = join(opencodeSource, entry.name);
        const destination = join(opencodeDestination, entry.name);
        try {
          await fs.lstat(destination);
          continue;
        } catch {
          // Destination does not exist; create symlink
        }
        try {
          const linkType = entry.isDirectory() ? 'dir' : 'file';
          await fs.symlink(source, destination, linkType);
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(`⚠️ Could not link .opencode/${entry.name}: ${message}`);
        }
      }
      console.log(`🔗 Linked .opencode contents (excluding snapshots)`);
    } catch {
      // .opencode doesn't exist; skip
    }
  }
}

// Export singleton instance
export const workspaceSnapshot = new WorkspaceSnapshotService();
