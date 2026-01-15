/**
 * Workspace snapshot service
 * Handles creating and managing snapshot workspaces (copies of repositories)
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { execCommand } from '../utils/shell';
import { getSnapshotPath } from '../utils/paths';
import { config } from '../config';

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
   */
  async createTempSnapshot(repo: string, issueNum: number): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      // Create temp snapshot with timestamp
      const tempId = `temp_${Date.now()}`;
      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, tempId);

      // Check if snapshot already exists
      try {
        await fs.access(snapshotPath);
        console.log(`📸 Snapshot already exists: ${snapshotPath}`);
        return snapshotPath;
      } catch {
        // Snapshot doesn't exist, create it
      }

      console.log(`📸 Creating snapshot workspace at: ${snapshotPath}`);
      console.log(`📸 Copying from: ${this.workspacePath}`);
      console.log(`📸 This will copy the entire repository to snapshot...`);

      // CRITICAL: Copy the entire repository directory to snapshot FIRST
      // Using rsync for efficient copying (preserves permissions, excludes .git initially)
      console.log(`📋 Step 1: Copying repository files (excluding .git)...`);
      const copyCmd = `rsync -a --exclude='.git' "${this.workspacePath}/" "${snapshotPath}/"`;
      await execCommand(copyCmd);
      console.log(`✅ Repository files copied`);

      // Also copy .git directory separately to preserve git history
      console.log(`📋 Step 2: Copying .git directory...`);
      const gitCopyCmd = `cp -r "${join(this.workspacePath, '.git')}" "${join(snapshotPath, '.git')}"`;
      try {
        await execCommand(gitCopyCmd);
        console.log(`✅ .git directory copied`);
      } catch (e) {
        console.warn(`⚠️ Could not copy .git directory (may not exist): ${e}`);
      }
      
      // Verify files were actually copied
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot copy failed! No files in snapshot: ${snapshotPath}`);
      }
      console.log(`✅ Snapshot copy verified: ${files.length} items copied`);
      console.log(`✅ Permissions preserved from original (copied as-is)`);

      console.log(`✅ Temporary snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      console.error('❌ Error creating temporary snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Rename snapshot workspace to include session ID
   */
  async renameSnapshot(oldPath: string, repo: string, issueNum: number, sessionId: string): Promise<string> {
    try {
      const newPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, sessionId);
      
      // Check if new path already exists
      try {
        await fs.access(newPath);
        console.log(`📸 Snapshot already exists at target: ${newPath}`);
        // Remove old temp snapshot
        await fs.rm(oldPath, { recursive: true, force: true });
        return newPath;
      } catch {
        // New path doesn't exist, rename
      }

      console.log(`🔄 Renaming snapshot: ${oldPath} → ${newPath}`);
      await fs.rename(oldPath, newPath);
      console.log(`✅ Snapshot renamed to: ${newPath}`);
      return newPath;
    } catch (e) {
      console.error('❌ Error renaming snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Create a snapshot workspace (copy of the repository) for a session
   * This ensures the original repo is not modified
   */
  async createSnapshot(repo: string, issueNum: number, sessionId: string): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, issueNum, sessionId);

      // Check if snapshot already exists
      try {
        await fs.access(snapshotPath);
        console.log(`📸 Snapshot already exists: ${snapshotPath}`);
        return snapshotPath;
      } catch {
        // Snapshot doesn't exist, create it
      }

      console.log(`📸 Creating snapshot workspace at: ${snapshotPath}`);
      console.log(`📸 Copying from: ${this.workspacePath}`);
      console.log(`📸 This will copy the entire repository to snapshot...`);

      // CRITICAL: Copy the entire repository directory to snapshot FIRST
      // Using rsync for efficient copying (preserves permissions, excludes .git initially)
      console.log(`📋 Step 1: Copying repository files (excluding .git)...`);
      const copyCmd = `rsync -a --exclude='.git' "${this.workspacePath}/" "${snapshotPath}/"`;
      await execCommand(copyCmd);
      console.log(`✅ Repository files copied`);

      // Also copy .git directory separately to preserve git history
      console.log(`📋 Step 2: Copying .git directory...`);
      const gitCopyCmd = `cp -r "${join(this.workspacePath, '.git')}" "${join(snapshotPath, '.git')}"`;
      try {
        await execCommand(gitCopyCmd);
        console.log(`✅ .git directory copied`);
      } catch (e) {
        console.warn(`⚠️ Could not copy .git directory (may not exist): ${e}`);
      }
      
      // Verify files were actually copied
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot copy failed! No files in snapshot: ${snapshotPath}`);
      }
      console.log(`✅ Snapshot copy verified: ${files.length} items copied`);
      console.log(`✅ Permissions preserved from original (copied as-is)`);

      console.log(`✅ Snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      console.error('❌ Error creating snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Clean up snapshot workspace (optional - can be called when session is done)
   */
  async cleanup(snapshotPath: string): Promise<void> {
    try {
      console.log(`🧹 Cleaning up snapshot workspace: ${snapshotPath}`);
      await fs.rm(snapshotPath, { recursive: true, force: true });
      console.log(`✅ Snapshot workspace cleaned up: ${snapshotPath}`);
    } catch (e) {
      console.error('❌ Error cleaning up snapshot workspace:', e);
      // Don't throw - cleanup failures shouldn't break the flow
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
}

// Export singleton instance
export const workspaceSnapshot = new WorkspaceSnapshotService();
