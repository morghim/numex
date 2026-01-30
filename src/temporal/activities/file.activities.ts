/**
 * File Activities
 * Temporal activities for file operations
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execCommand } from '../../utils/shell.js';
import { removeWorktree, worktreeExists } from '../../utils/git-worktree.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

/**
 * Create workspace snapshot
 */
export async function createWorkspaceSnapshotActivity(
  sourcePath: string,
  destinationPath: string
): Promise<string> {
  try {
    // Ensure destination directory exists
    await fs.mkdir(destinationPath, { recursive: true });

    // Copy files using rsync (excludes heavy folders)
    await execCommand(
      `rsync -a --exclude='.git' --exclude='.opencode' --exclude='node_modules' --exclude='.cache' "${sourcePath}/" "${destinationPath}/"`
    );

    // Copy .git directory separately if it exists
    const gitSource = path.join(sourcePath, '.git');
    try {
      await fs.access(gitSource);
      await execCommand(`cp -r "${gitSource}" "${path.join(destinationPath, '.git')}"`);
    } catch {
      // .git doesn't exist, that's okay
    }

    // Link shared directories to avoid copying heavy folders
    await linkSharedDirs(sourcePath, destinationPath);

    // Verify snapshot was created
    const files = await fs.readdir(destinationPath);
    if (files.length === 0) {
      throw new Error('Snapshot creation failed: no files copied');
    }

    return destinationPath;
  } catch (error: any) {
    throw new Error(`Failed to create workspace snapshot: ${error.message}`);
  }
}

async function linkSharedDirs(sourcePath: string, destinationPath: string): Promise<void> {
  const sharedDirs = ['node_modules', '.cache'];

  for (const dir of sharedDirs) {
    const source = path.join(sourcePath, dir);
    const destination = path.join(destinationPath, dir);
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
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`Failed to link ${dir}: ${message}`);
    }
  }

  const opencodeSource = path.join(sourcePath, '.opencode');
  const opencodeDestination = path.join(destinationPath, '.opencode');
  try {
    await fs.access(opencodeSource);
    await fs.mkdir(opencodeDestination, { recursive: true });
    const entries = await fs.readdir(opencodeSource, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'snapshots') continue;
      const source = path.join(opencodeSource, entry.name);
      const destination = path.join(opencodeDestination, entry.name);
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
        logger.warn(`Failed to link .opencode/${entry.name}: ${message}`);
      }
    }
  } catch {
    // .opencode doesn't exist; skip
  }
}

/**
 * Verify workspace exists and is accessible
 */
export async function verifyWorkspaceActivity(
  workspacePath: string
): Promise<{
  exists: boolean;
  accessible: boolean;
  fileCount: number;
  error?: string;
}> {
  try {
    await fs.access(workspacePath);
    const files = await fs.readdir(workspacePath);
    
    return {
      exists: true,
      accessible: true,
      fileCount: files.length,
    };
  } catch (error: any) {
    return {
      exists: false,
      accessible: false,
      fileCount: 0,
      error: error.message,
    };
  }
}

/**
 * Clean up workspace snapshot
 * Uses git worktree remove for proper cleanup if it's a worktree
 */
export async function cleanupWorkspaceSnapshotActivity(
  snapshotPath: string
): Promise<void> {
  try {
    // Check if this is a worktree and remove it properly
    if (await worktreeExists(snapshotPath)) {
      await removeWorktree(config.workspacePath, snapshotPath);
    } else {
      // Not a worktree, use regular deletion
      await fs.rm(snapshotPath, { recursive: true, force: true });
    }
  } catch (error: any) {
    // Don't throw - cleanup failures shouldn't break the flow
    logger.warn(`Failed to cleanup snapshot ${snapshotPath}: ${error.message}`);
  }
}

/**
 * Resolve snapshot workspace for issue
 * Returns existing session workspace or creates a new temp snapshot
 */
export async function resolveSnapshotWorkspaceForIssueActivity(
  repo: string,
  issueNum: number
): Promise<{
  workspacePath: string;
  sessionId: string | null;
  cleanupWorkspace: boolean;
}> {
  logger.info(`🔨 [Activity] Resolving snapshot workspace for issue`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   Issue #: ${issueNum}`);
  
  try {
    const { sessionManager } = await import('../../services/session-manager.js');
    const { workspaceSnapshot } = await import('../../services/workspace-snapshot.js');
    
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      logger.info(`✅ [Activity] Using existing session workspace: ${sessionInfo.snapshotWorkspacePath}`);
      return { 
        workspacePath: sessionInfo.snapshotWorkspacePath, 
        sessionId: sessionInfo.sessionId, 
        cleanupWorkspace: false 
      };
    }
    
    logger.info(`📸 [Activity] Creating new temp snapshot workspace`);
    const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
    logger.info(`✅ [Activity] Temp snapshot created: ${tempSnapshotPath}`);
    
    return { 
      workspacePath: tempSnapshotPath, 
      sessionId: sessionInfo?.sessionId || null, 
      cleanupWorkspace: true 
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to resolve snapshot workspace`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   Issue #: ${issueNum}`);
    logger.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to resolve snapshot workspace: ${errorMessage}`);
  }
}
