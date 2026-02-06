/**
 * File Activities
 * Temporal activities for file operations
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execCommand } from '../../utils/shell.js';
import { removeWorktree, worktreeExists, listWorktrees } from '../../utils/git-worktree.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import { config } from '../../config/index.js';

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
      console.warn(`Failed to link ${dir}: ${message}`);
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
        console.warn(`Failed to link .opencode/${entry.name}: ${message}`);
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
 * Safety check: refuse to delete a path that is a real project workspace.
 * Returns true if the path is safe to delete, false if it should be protected.
 */
async function isSafeToDelete(targetPath: string, baseRepoPath?: string): Promise<boolean> {
  const resolved = path.resolve(targetPath);

  // 1. Never delete root-level or very short paths
  if (resolved === '/' || resolved.split(path.sep).filter(Boolean).length < 2) {
    console.error(`🛡️ SAFETY: Refusing to delete root-level path: ${resolved}`);
    return false;
  }

  // 2. Never delete the configured workspace path
  const configWorkspace = path.resolve(config.workspacePath);
  if (resolved === configWorkspace) {
    console.error(`🛡️ SAFETY: Refusing to delete config workspace: ${resolved}`);
    return false;
  }

  // 3. Never delete the provided base repo path
  if (baseRepoPath) {
    const resolvedBase = path.resolve(baseRepoPath);
    if (resolved === resolvedBase) {
      console.error(`🛡️ SAFETY: Refusing to delete base repo path: ${resolved}`);
      return false;
    }
  }

  // 4. Never delete the workspaces root directory itself
  const workspacesRoot = path.resolve(config.workspacesDir);
  if (resolved === workspacesRoot) {
    console.error(`🛡️ SAFETY: Refusing to delete workspaces root: ${resolved}`);
    return false;
  }

  // 5. Check if path is a real git repo (has .git as a directory, not a file).
  //    Worktrees have .git as a file; real repos have .git as a directory.
  //    We should never delete a real git repo through cleanup.
  try {
    const gitPath = path.join(resolved, '.git');
    const gitStat = await fs.stat(gitPath);
    if (gitStat.isDirectory()) {
      console.error(`🛡️ SAFETY: Refusing to delete real git repo (has .git directory): ${resolved}`);
      return false;
    }
  } catch {
    // .git doesn't exist or can't be accessed — not a git repo, safe to proceed
  }

  // 6. Verify path is inside a known snapshots/agent-workspaces directory
  const snapshotsRoot = path.resolve(config.snapshotsDir);
  const openCodeSnapshots = path.join(configWorkspace, '.opencode', 'snapshots');
  const agentWorkspaces = path.join(snapshotsRoot, 'agent-workspaces');
  const baseOpenCode = baseRepoPath
    ? path.join(path.resolve(baseRepoPath), '.opencode', 'snapshots')
    : null;

  const allowedPrefixes = [
    snapshotsRoot,
    openCodeSnapshots,
    agentWorkspaces,
    ...(baseOpenCode ? [baseOpenCode] : []),
  ];

  const isInsideAllowedDir = allowedPrefixes.some(
    (prefix) => resolved.startsWith(prefix + path.sep) || resolved.startsWith(prefix + '/')
  );

  if (!isInsideAllowedDir) {
    console.error(
      `🛡️ SAFETY: Refusing to delete path outside known snapshot/agent-workspace directories: ${resolved}`
    );
    console.error(`   Allowed prefixes: ${allowedPrefixes.join(', ')}`);
    return false;
  }

  return true;
}

/**
 * Clean up workspace snapshot
 * Uses git worktree remove for proper cleanup if it's a worktree.
 * @param snapshotPath - Path to the snapshot/worktree to remove
 * @param baseRepoPath - Optional base repo path (e.g. from URL workspace); when provided, used for removeWorktree instead of config
 */
export async function cleanupWorkspaceSnapshotActivity(
  snapshotPath: string,
  baseRepoPath?: string
): Promise<void> {
  try {
    const repoPath = baseRepoPath ?? config.workspacePath;

    // Safety check: refuse to delete project workspaces
    if (!(await isSafeToDelete(snapshotPath, repoPath))) {
      console.error(`🛡️ BLOCKED: cleanupWorkspaceSnapshotActivity refusing to delete: ${snapshotPath}`);
      return;
    }

    // Unlink symlinks before deletion to prevent following them into real directories
    await unlinkSymlinksBeforeDelete(snapshotPath);

    // Check if this is a worktree and remove it properly
    if (await worktreeExists(snapshotPath)) {
      await removeWorktree(repoPath, snapshotPath);
    } else {
      // Not a worktree, use regular deletion
      await fs.rm(snapshotPath, { recursive: true, force: true });
    }
  } catch (error: any) {
    // Don't throw - cleanup failures shouldn't break the flow
    console.warn(`Failed to cleanup snapshot ${snapshotPath}: ${error.message}`);
  }
}

/**
 * Remove known symlinks (node_modules, .cache) before recursive deletion
 * to prevent following them into real shared directories.
 */
async function unlinkSymlinksBeforeDelete(dirPath: string): Promise<void> {
  const knownSymlinkDirs = ['node_modules', '.cache'];
  for (const dir of knownSymlinkDirs) {
    const target = path.join(dirPath, dir);
    try {
      const stat = await fs.lstat(target);
      if (stat.isSymbolicLink()) {
        await fs.unlink(target); // removes the symlink itself, NOT the target
        console.log(`🔗 Unlinked symlink before delete: ${target}`);
      }
    } catch {
      // Doesn't exist or can't access — skip
    }
  }
}

/**
 * Resolve snapshot workspace for issue
 * Returns existing session workspace or creates a new temp snapshot.
 * @param workspacePathOverride - Optional workspace path (e.g. from URL); when provided, snapshot is created from this repo instead of config
 */
export async function resolveSnapshotWorkspaceForIssueActivity(
  repo: string,
  issueNum: number,
  workspacePathOverride?: string
): Promise<{
  workspacePath: string;
  sessionId: string | null;
  cleanupWorkspace: boolean;
}> {
  console.log(`🔨 [Activity] Resolving snapshot workspace for issue`);
  console.log(`   Repo: ${repo}`);
  console.log(`   Issue #: ${issueNum}`);
  if (workspacePathOverride) {
    console.log(`   Workspace path (URL): ${workspacePathOverride}`);
  }
  
  try {
    const { sessionManager } = await import('../../services/session-manager.js');
    const { WorkspaceSnapshotService, workspaceSnapshot } = await import('../../services/workspace-snapshot.js');
    
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      console.log(`✅ [Activity] Using existing session workspace: ${sessionInfo.snapshotWorkspacePath}`);
      return { 
        workspacePath: sessionInfo.snapshotWorkspacePath, 
        sessionId: sessionInfo.sessionId, 
        cleanupWorkspace: false 
      };
    }
    
    const snapshotService = workspacePathOverride
      ? new WorkspaceSnapshotService(undefined, workspacePathOverride)
      : workspaceSnapshot;
    console.log(`📸 [Activity] Creating new temp snapshot workspace`);
    const tempSnapshotPath = await snapshotService.createTempSnapshot(repo, issueNum);
    console.log(`✅ [Activity] Temp snapshot created: ${tempSnapshotPath}`);
    
    return { 
      workspacePath: tempSnapshotPath, 
      sessionId: sessionInfo?.sessionId || null, 
      cleanupWorkspace: true 
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to resolve snapshot workspace`);
    console.error(`   Repo: ${repo}`);
    console.error(`   Issue #: ${issueNum}`);
    console.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to resolve snapshot workspace: ${errorMessage}`);
  }
}

/**
 * Find an existing worktree for an issue by scanning git worktrees for branches
 * matching `issue-{issueNum}-*`.
 * Returns the worktree path if found, null otherwise.
 */
export async function findExistingIssueWorktreeActivity(
  workspacePath: string,
  issueNum: number
): Promise<string | null> {
  console.log(`🔍 [Activity] Looking for existing worktree for issue #${issueNum}`);
  const actualWorkspacePath = mapWorkspacePath(workspacePath);
  console.log(`   Base repo: ${actualWorkspacePath}`);

  try {
    const worktrees = await listWorktrees(actualWorkspacePath);
    console.log(`   Found ${worktrees.length} worktrees total`);

    // Branch refs look like "refs/heads/issue-297-1770331063312"
    // The `branch` field from listWorktrees contains the HEAD SHA, but the porcelain
    // output also has a `branch` line.  However our listWorktrees helper stores HEAD
    // in `branch`.  We need to use execCommand to get the actual branch name per
    // worktree.  Instead, we'll scan the worktree directories for ones whose
    // checked-out branch matches the issue pattern.
    const { escapeShell } = await import('../../utils/shell.js');

    const issuePattern = `issue-${issueNum}-`;
    let bestMatch: { path: string; branch: string } | null = null;

    for (const wt of worktrees) {
      try {
        const { stdout } = await execCommand(
          `git -C ${escapeShell(wt.path)} rev-parse --abbrev-ref HEAD`
        );
        const branch = stdout.trim();
        if (branch.startsWith(issuePattern)) {
          console.log(`   ✅ Found worktree on branch ${branch}: ${wt.path}`);
          // Prefer the most recent one (later timestamp in name)
          if (!bestMatch || wt.path > bestMatch.path) {
            bestMatch = { path: wt.path, branch };
          }
        }
      } catch {
        // Skip worktrees where we can't get branch info
        continue;
      }
    }

    if (bestMatch) {
      // Verify the worktree is still valid and accessible
      try {
        await fs.access(bestMatch.path);
        const files = await fs.readdir(bestMatch.path);
        if (files.length > 0) {
          console.log(`✅ [Activity] Using existing issue worktree: ${bestMatch.path} (branch: ${bestMatch.branch})`);
          return bestMatch.path;
        }
      } catch {
        console.log(`⚠️ [Activity] Worktree found but not accessible: ${bestMatch.path}`);
      }
    }

    console.log(`ℹ️ [Activity] No existing worktree found for issue #${issueNum}`);
    return null;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️ [Activity] Error searching for issue worktree: ${errorMessage}`);
    return null; // Non-fatal — caller will fall back to creating a new snapshot
  }
}
