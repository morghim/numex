/**
 * File Activities
 * Temporal activities for file operations
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execCommand } from '../../utils/shell';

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

    // Copy files using rsync (excludes .git initially)
    await execCommand(
      `rsync -a --exclude='.git' "${sourcePath}/" "${destinationPath}/"`
    );

    // Copy .git directory separately if it exists
    const gitSource = path.join(sourcePath, '.git');
    try {
      await fs.access(gitSource);
      await execCommand(`cp -r "${gitSource}" "${path.join(destinationPath, '.git')}"`);
    } catch {
      // .git doesn't exist, that's okay
    }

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
 */
export async function cleanupWorkspaceSnapshotActivity(
  snapshotPath: string
): Promise<void> {
  try {
    await fs.rm(snapshotPath, { recursive: true, force: true });
  } catch (error: any) {
    // Don't throw - cleanup failures shouldn't break the flow
    console.warn(`Failed to cleanup snapshot ${snapshotPath}: ${error.message}`);
  }
}
