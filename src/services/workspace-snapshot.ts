/**
 * Workspace snapshot service
 * Handles creating and managing snapshot workspaces using git worktrees
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { execCommand, escapeShell } from '../utils/shell.js';
import { getSnapshotPath } from '../utils/paths.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import {
  createWorktree,
  removeWorktree,
  generateSnapshotBranchName,
  worktreeExists,
  pullWorkspaceRoot,
['', }]

/**
 * Fix git repository permissions to ensure write access
 * This is a best-effort attempt to fix permission issues
 */
async function fixGitRepositoryPermissions(repoPath: string): Promise<void> {
  try {
    const gitDir = join(repoPath, '.git');
    const objectsDir = join(gitDir, 'objects');
    
    // Try to fix permissions on .git/objects directory
    // This might fail if we don't have root permissions, but we try anyway
    try {
      await execCommand(`chmod -R u+w ${escapeShell(objectsDir)}`, { cwd: repoPath });
      logger.info(`✅ Fixed permissions for ${objectsDir}`);
    } catch {
      // If chmod fails, try with chmod 777 (more permissive)
      try {
        await execCommand(`chmod -R 777 ${escapeShell(objectsDir)}`, { cwd: repoPath });
        logger.info(`✅ Fixed permissions (777) for ${objectsDir}`);
      } catch (chmodError) {
        logger.warn(`⚠️  Could not fix permissions for ${objectsDir}: ${chmodError instanceof Error ? chmodError.message : String(chmodError)}`);
      }
    }
    
    // Also try to fix permissions on the entire .git directory
    try {
      await execCommand(`chmod -R u+w ${escapeShell(gitDir)}`, { cwd: repoPath });
    } catch {
      try {
        await execCommand(`chmod -R 777 ${escapeShell(gitDir)}`, { cwd: repoPath });
      } catch {
        // Ignore - permissions might already be correct or we don't have access
      }
    }
  } catch (error) {
    // Non-critical - just log and continue
    logger.warn(`⚠️  Could not fix git repository permissions: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Find the actual git repository path
 * Checks if the given path is a git repository, if not, tries common locations
 */
async function findGitRepository(basePath: string): Promise<string> {
  // Check if basePath is a git repository
  try {
    await execCommand(`git -C ${escapeShell(basePath)} rev-parse --git-dir`, { cwd: basePath });
    // Fix permissions when we find the repository
    await fixGitRepositoryPermissions(basePath);
    return basePath;
  } catch {
    // Not a git repository, try common locations
    const possiblePaths = [
      join(process.env.WORKSPACES_DIR || '/workspaces', 'numrh-development-platform'),
      '/workspaces/numrh-development-platform',
      '/app/workspaces/numrh-development-platform',
    ];

    for (const possiblePath of possiblePaths) {
      try {
        await fs.access(possiblePath);
        await execCommand(`git -C ${escapeShell(possiblePath)} rev-parse --git-dir`, { cwd: possiblePath });
        logger.info(`✅ Found git repository at: ${possiblePath}`);
        // Fix permissions when we find the repository
        await fixGitRepositoryPermissions(possiblePath);
        return possiblePath;
      } catch {
        // Continue to next path
      }
    }

    // If none found, return original path (will fail later with better error message)
    logger.warn(`⚠️  Could not find git repository. Using base path: ${basePath}`);
    return basePath;
  }
}

/**
 * Derive the Cursor agent project directory name from a workspace path.
 * Mirrors the Cursor CLI convention: strip leading '/', replace '/' and '_' with '-',
 * remove '.' path segments (like .opencode), and lowercase.
 */
function workspacePathToProjectDirName(workspacePath: string): string {
  return workspacePath
    .replace(/^\/+/, '')          // strip leading slashes
    .replace(/\./g, '')           // remove dots (e.g. .opencode → opencode)
    .replace(/[/_]/g, '-')        // replace / and _ with -
    .replace(/-+/g, '-')          // collapse consecutive dashes
    .replace(/-+$/, '')           // strip trailing dash
    .toLowerCase();
}

/**
 * Ensure the Cursor agent project directory has the files needed for MCP to work:
 *   - .workspace-trusted   — marks workspace as trusted so MCP servers are enabled
 *   - mcp-approvals.json   — pre-approves all configured MCP servers
 *
 * Without these files the spawned agent cannot connect to MCP servers even when
 * --approve-mcps is passed, because the project has never been opened interactively.
 */
async function ensureMCPWorkspaceFiles(snapshotPath: string): Promise<void> {
  try {
    // Determine Cursor agent config directory (HOME/.cursor or /root/.cursor in containers)
    const home = process.env.HOME || '/root';
    const cursorConfigDir = join(home, '.cursor');

    const projectDirName = workspacePathToProjectDirName(snapshotPath);
    const projectDir = join(cursorConfigDir, 'projects', projectDirName);

    // Ensure project directory exists
    await fs.mkdir(projectDir, { recursive: true });

    // 1. Write .workspace-trusted
    const trustedPath = join(projectDir, '.workspace-trusted');
    try {
      await fs.access(trustedPath);
      // Already exists — skip
    } catch {
      const trustedContent = JSON.stringify({
        trustedAt: new Date().toISOString(),
        workspacePath: snapshotPath,
      }, null, 2);
      await fs.writeFile(trustedPath, trustedContent, 'utf-8');
      logger.info(`✅ Created .workspace-trusted for ${projectDirName}`);
    }

    // 2. Write mcp-approvals.json — prefer current mcp.json server names so new/renamed
    //    MCPs (e.g. "todo") are always included; copy from another project only if mcp.json
    //    is missing. Placeholder hashes are accepted by Cursor when --approve-mcps is used.
    const approvalsPath = join(projectDir, 'mcp-approvals.json');
    try {
      await fs.access(approvalsPath);
      // Already exists — skip
    } catch {
      let approvals: string[] = [];

      // Prefer generating from mcp.json so the list stays in sync with current config
      // (avoids stale list when MCPs are added/renamed, e.g. in Docker with .cursur mounted)
      try {
        const mcpJsonPath = join(cursorConfigDir, 'mcp.json');
        const mcpContent = await fs.readFile(mcpJsonPath, 'utf-8');
        const mcpConfig = JSON.parse(mcpContent);
        const serverNames = Object.keys(mcpConfig.mcpServers || mcpConfig || {});
        if (serverNames.length > 0) {
          approvals = serverNames.map(name => `${name}-0000000000000000`);
          logger.info(`✅ Generated mcp-approvals from mcp.json for ${projectDirName} (${approvals.length} servers)`);
        }
      } catch {
        // mcp.json missing or invalid — try copy below
      }

      // Fallback: copy from an existing project if we have no list from mcp.json
      if (approvals.length === 0) {
        try {
          const projectsDir = join(cursorConfigDir, 'projects');
          const entries = await fs.readdir(projectsDir, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isDirectory() || entry.name === projectDirName) continue;
            const candidatePath = join(projectsDir, entry.name, 'mcp-approvals.json');
            try {
              const content = await fs.readFile(candidatePath, 'utf-8');
              const parsed = JSON.parse(content);
              if (Array.isArray(parsed) && parsed.length > 0) {
                approvals = parsed;
                logger.info(`✅ Copied mcp-approvals from project ${entry.name}`);
                break;
              }
            } catch {
              continue;
            }
          }
        } catch {
          // Ignore errors scanning projects
        }
      }

      await fs.writeFile(approvalsPath, JSON.stringify(approvals, null, 2), 'utf-8');
      logger.info(`✅ Created mcp-approvals.json for ${projectDirName} (${approvals.length} servers)`);
    }
  } catch (error) {
    // Non-critical — agent may still work with --approve-mcps flag alone
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️ Could not set up MCP workspace files: ${msg}`);
  }
}

/**
 * Enable Corepack when package.json declares a packageManager field (e.g. "yarn@4.6.0").
 * This ensures the correct package manager version is used instead of the global one.
 */
async function enableCorepackIfNeeded(workspacePath: string): Promise<void> {
  const { promises: fsLocal } = await import('fs');
  const { join: joinLocal } = await import('path');
  try {
    const pkgRaw = await fsLocal.readFile(joinLocal(workspacePath, 'package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw);
    if (pkg.packageManager && typeof pkg.packageManager === 'string') {
      logger.info(`   🔧 packageManager field detected: ${pkg.packageManager} — enabling Corepack`);
      try {
        await execCommand('corepack enable', { cwd: workspacePath });
        logger.info(`   ✅ Corepack enabled`);
      } catch (corepackError: unknown) {
        const msg = corepackError instanceof Error ? corepackError.message : String(corepackError);
        logger.warn(`   ⚠️ corepack enable failed (non-fatal): ${msg}`);
      }
    }
  } catch {
    // No package.json or parse error — skip
  }
}

/**
 * Detect the package manager and install dependencies in a workspace.
 * Tries yarn (frozen-lockfile), then pnpm, then npm based on lock files present.
 * Enables Corepack when the project declares a packageManager field.
 */
async function installDependencies(workspacePath: string): Promise<void> {
  const { promises: fsLocal } = await import('fs');
  const { join: joinLocal } = await import('path');

  // Check if package.json exists — skip if not a Node project
  try {
    await fsLocal.access(joinLocal(workspacePath, 'package.json'));
  } catch {
    logger.info(`   ⏭️ No package.json found, skipping dependency install`);
    return;
  }

  // Enable Corepack if packageManager field is present (e.g. yarn@4.x)
  await enableCorepackIfNeeded(workspacePath);

  // Detect package manager from lock files
  let installCmd = 'yarn install --frozen-lockfile';
  try {
    await fsLocal.access(joinLocal(workspacePath, 'pnpm-lock.yaml'));
    installCmd = 'pnpm install --frozen-lockfile';
  } catch {
    try {
      await fsLocal.access(joinLocal(workspacePath, 'package-lock.json'));
      installCmd = 'npm ci';
    } catch {
      // Default to yarn
    }
  }

  logger.info(`   📦 Installing dependencies: ${installCmd}`);
  try {
    await execCommand(installCmd, { cwd: workspacePath });
    logger.info(`   ✅ Dependencies installed successfully`);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    // Try without frozen-lockfile as fallback (lock file might be out of sync)
    logger.warn(`   ⚠️ Install failed with frozen lockfile, retrying without: ${msg}`);
    const fallbackCmd = installCmd
      .replace(' --frozen-lockfile', '')
      .replace(' ci', ' install');
    try {
      await execCommand(fallbackCmd, { cwd: workspacePath });
      logger.info(`   ✅ Dependencies installed (fallback)`);
    } catch (fallbackError: unknown) {
      const fallbackMsg = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      logger.error(`   ❌ Dependency install failed: ${fallbackMsg}`);
      // Don't throw — let the build step report the actual error
    }
  }
}

export class WorkspaceSnapshotService {
  private snapshotsDir: string;
  private workspacePath: string;
  private baseRepoPath: string | null = null;

  constructor(snapshotsDir?: string, workspacePath?: string) {
    this.snapshotsDir = snapshotsDir || config.snapshotsDir;
    this.workspacePath = workspacePath || config.workspacePath;
  }

  /**
   * Get the base git repository path (cached after first lookup)
   */
  private async getBaseRepoPath(): Promise<string> {
    if (this.baseRepoPath) {
      return this.baseRepoPath;
    }
    this.baseRepoPath = await findGitRepository(this.workspacePath);
    return this.baseRepoPath;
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
        logger.info(`📸 Snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      logger.info(`📸 Creating snapshot worktree at: ${snapshotPath}`);
      
      // Generate branch name for this snapshot
      const branchName = generateSnapshotBranchName(repo, issueNum, tempId);

      // Create worktree using git worktree
      const baseRepoPath = await this.getBaseRepoPath();
      logger.info(`📸 Base repository: ${baseRepoPath}`);
      await createWorktree(baseRepoPath, snapshotPath, branchName);

      // Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Install dependencies fresh (no symlinked node_modules)
      await installDependencies(snapshotPath);

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      logger.info(`✅ Snapshot worktree verified: ${files.length} items`);
      logger.info(`✅ Worktree branch: ${branchName}`);

      // Ensure MCP workspace files exist so agent can use MCP tools
      await ensureMCPWorkspaceFiles(snapshotPath);

      logger.info(`✅ Temporary snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      logger.error('❌ Error creating temporary snapshot workspace:', e);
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
      const baseRepoPath = await this.getBaseRepoPath();
      
      // Check if new path already exists
      if (await worktreeExists(newPath)) {
        logger.info(`📸 Snapshot already exists at target: ${newPath}`);
        // Remove old temp snapshot worktree
        await removeWorktree(baseRepoPath, oldPath);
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

      logger.info(`🔄 Moving snapshot worktree: ${oldPath} → ${newPath}`);
      
      // Create new worktree at the new path
      const newBranchName = generateSnapshotBranchName(repo, issueNum, sessionId);
      await createWorktree(baseRepoPath, newPath, newBranchName);

      // Copy any uncommitted changes from old worktree to new (if needed)
      // Note: This is a simplified approach - in practice, you might want to stash/commit first
      try {
        const { stdout: status } = await execCommand(`git -C ${oldPath} status --porcelain`);
        if (status.trim()) {
          logger.info(`⚠️  Old worktree has uncommitted changes - they will be lost`);
          logger.info(`   Consider committing changes before renaming snapshots`);
        }
      } catch {
        // Ignore status check errors
      }

      // Link shared directories to new worktree
      await this.linkSharedDirs(newPath);

      // Run workspace init commands if any are configured
      const baseRepoPath = await this.getBaseRepoPath();
      const initCommands = await getWorkspaceInitCommands(baseRepoPath);
      if (initCommands.length > 0) {
        logger.info(`🚀 Running ${initCommands.length} workspace init commands...`);
        const success = await runWorkspaceInitCommands(snapshotPath, initCommands);
        if (!success) {
          logger.error(`❌ Workspace init commands failed, but continuing...`);
        }
      }
      await removeWorktree(baseRepoPath, oldPath);

      logger.info(`✅ Snapshot worktree moved to: ${newPath}`);
      return newPath;
    } catch (e) {
      logger.error('❌ Error renaming snapshot workspace:', e);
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
        logger.info(`📸 Snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      logger.info(`📸 Creating snapshot worktree at: ${snapshotPath}`);
      
      // Generate branch name for this snapshot
      const branchName = generateSnapshotBranchName(repo, issueNum, sessionId);

      // Create worktree using git worktree
      const baseRepoPath = await this.getBaseRepoPath();
      logger.info(`📸 Base repository: ${baseRepoPath}`);
      await createWorktree(baseRepoPath, snapshotPath, branchName);

      // Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Install dependencies fresh (no symlinked node_modules)
      await installDependencies(snapshotPath);

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      logger.info(`✅ Snapshot worktree verified: ${files.length} items`);
      logger.info(`✅ Worktree branch: ${branchName}`);

      // Ensure MCP workspace files exist so agent can use MCP tools
      await ensureMCPWorkspaceFiles(snapshotPath);

      logger.info(`✅ Snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      logger.error('❌ Error creating snapshot workspace:', e);
      throw e;
    }
  }

  /**
   * Safety check: refuse to delete a path that looks like a real project workspace.
   */
  private async isSafeToDelete(targetPath: string, baseRepoPath?: string): Promise<boolean> {
    const { resolve: pathResolve } = await import('path');
    const resolved = pathResolve(targetPath);

    // Never delete root-level or very short paths
    if (resolved === '/' || resolved.split('/').filter(Boolean).length < 2) {
      logger.error(`🛡️ SAFETY: Refusing to delete root-level path: ${resolved}`);
      return false;
    }

    // Never delete the configured workspace path
    const configWorkspace = pathResolve(this.workspacePath);
    if (resolved === configWorkspace) {
      logger.error(`🛡️ SAFETY: Refusing to delete workspace path: ${resolved}`);
      return false;
    }

    // Never delete the base repo path
    if (baseRepoPath) {
      const resolvedBase = pathResolve(baseRepoPath);
      if (resolved === resolvedBase) {
        logger.error(`🛡️ SAFETY: Refusing to delete base repo path: ${resolved}`);
        return false;
      }
    }

    // Check if this is a real git repo (has .git as a directory, not a file)
    try {
      const gitPath = join(resolved, '.git');
      const gitStat = await fs.stat(gitPath);
      if (gitStat.isDirectory()) {
        logger.error(`🛡️ SAFETY: Refusing to delete real git repo (has .git directory): ${resolved}`);
        return false;
      }
    } catch {
      // .git doesn't exist — safe to proceed
    }

    return true;
  }

  /**
   * Clean up snapshot workspace (optional - can be called when session is done)
   * Uses git worktree remove for proper cleanup.
   * @param baseRepoPathOverride - When provided (e.g. workspace path from webhook), use this as the git repo path for removeWorktree
   */
  async cleanup(snapshotPath: string, baseRepoPathOverride?: string): Promise<void> {
    try {
      logger.info(`🧹 Cleaning up snapshot workspace: ${snapshotPath}`);
      
      const baseRepoPath = baseRepoPathOverride != null
        ? await findGitRepository(baseRepoPathOverride)
        : await this.getBaseRepoPath();

      // Safety check: refuse to delete project workspaces
      if (!(await this.isSafeToDelete(snapshotPath, baseRepoPath))) {
        logger.error(`🛡️ BLOCKED: workspace-snapshot cleanup refusing to delete: ${snapshotPath}`);
        return;
      }

      await removeWorktree(baseRepoPath, snapshotPath);
      
      logger.info(`✅ Snapshot workspace cleaned up: ${snapshotPath}`);
    } catch (e) {
      logger.error('❌ Error cleaning up snapshot workspace:', e);
      // Don't throw - cleanup failures shouldn't break the flow
    }
  }

  /**
   * Create a PR snapshot workspace optimized for PR checkout
   * Tries to create worktree directly on PR branch (most efficient)
   * Falls back to base branch + checkout if PR branch is already checked out
   * @param baseRepoPathOverride - When provided (e.g. from webhook workspace URL), use this as the git repo path instead of config
   */
  async createPRSnapshot(
    repo: string,
    prNumber: number,
    prBranchName: string,
    prRemote: string = 'origin',
    baseRepoPathOverride?: string
  ): Promise<string> {
    try {
      // Ensure snapshots directory exists
      await fs.mkdir(this.snapshotsDir, { recursive: true });

      // Create temp snapshot with timestamp
      const tempId = `temp_${Date.now()}`;
      const snapshotPath = getSnapshotPath(this.snapshotsDir, repo, prNumber, tempId);

      // Check if worktree already exists
      if (await worktreeExists(snapshotPath)) {
        logger.info(`📸 PR snapshot worktree already exists: ${snapshotPath}`);
        return snapshotPath;
      }

      logger.info(`📸 Creating optimized PR snapshot worktree at: ${snapshotPath}`);
      logger.info(`📸 PR branch: ${prBranchName} from ${prRemote}`);

      // Import optimized function
      const { createWorktreeOnRemoteBranch } = await import('../utils/git-worktree.js');
      const { execCommand, escapeShell } = await import('../utils/shell.js');

      // Resolve base repo path: use override from request (e.g. webhook workspace) or singleton config
      const baseRepoPathToUse = baseRepoPathOverride != null
        ? await findGitRepository(baseRepoPathOverride)
        : await this.getBaseRepoPath();

      // Fetch and pull workspace root so PR worktree is created from latest code (avoids conflicts)
      try {
        logger.info(`📥 Fetching latest from origin on base repo: ${baseRepoPathToUse}`);
        await execCommand(`git -C ${escapeShell(baseRepoPathToUse)} fetch origin`, { cwd: baseRepoPathToUse });
        logger.info(`✅ Base repo fetched latest from origin`);
        await pullWorkspaceRoot(baseRepoPathToUse);
      } catch (fetchErr) {
        logger.warn(`⚠️  git fetch/pull on base repo failed (non-fatal): ${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)}`);
      }

      // Prune stale worktrees before creating a new one to avoid BRANCH_ALREADY_CHECKED_OUT
      try {
        await execCommand(`git -C ${escapeShell(baseRepoPathToUse)} worktree prune`);
        logger.info(`🧹 Pruned stale worktrees`);
      } catch (pruneErr) {
        logger.warn(`⚠️  Worktree prune failed (non-fatal): ${pruneErr instanceof Error ? pruneErr.message : String(pruneErr)}`);
      }

      // Try to create worktree directly on PR branch (OPTIMIZED PATH)
      try {
        logger.info(`📸 Base repository: ${baseRepoPathToUse}`);
        const remoteBranch = `${prRemote}/${prBranchName}`;
        await createWorktreeOnRemoteBranch(
          baseRepoPathToUse,
          snapshotPath,
          remoteBranch,
          prBranchName
        );
        logger.info(`✅ Worktree created directly on PR branch: ${prBranchName}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        // If branch is already checked out, fall back to base branch + checkout
        if (errorMessage.includes('BRANCH_ALREADY_CHECKED_OUT') || 
            errorMessage.includes('already checked out')) {
          logger.warn(`⚠️  PR branch ${prBranchName} already checked out, using fallback method...`);
          
          // Fallback: Create on base branch, then checkout PR branch
          const baseRepoPath = baseRepoPathToUse;
          const branchName = generateSnapshotBranchName(repo, prNumber, tempId);
          await createWorktree(baseRepoPath, snapshotPath, branchName);
          
          // Fetch and checkout PR branch
          await execCommand(
            `cd ${escapeShell(snapshotPath)} && git fetch ${escapeShell(prRemote)} ${escapeShell(prBranchName)}`
          );
          
          // Check if branch exists locally
          let branchExists = false;
          try {
            await execCommand(
              `cd ${escapeShell(snapshotPath)} && git show-ref --verify --quiet refs/heads/${escapeShell(prBranchName)}`
            );
            branchExists = true;
            logger.info(`ℹ️  Branch ${prBranchName} already exists locally`);
          } catch {
            // Branch doesn't exist locally
            branchExists = false;
          }
          
          if (branchExists) {
            // Branch exists, just checkout
            try {
              await execCommand(
                `cd ${escapeShell(snapshotPath)} && git checkout ${escapeShell(prBranchName)}`
              );
              logger.info(`✅ Checked out existing branch: ${prBranchName}`);
            } catch (checkoutError) {
              // If checkout fails (e.g., branch is already checked out), try to reset to remote
              const errorMsg = checkoutError instanceof Error ? checkoutError.message : String(checkoutError);
              logger.warn(`⚠️  Checkout failed: ${errorMsg}, trying to reset to remote...`);
              await execCommand(
                `cd ${escapeShell(snapshotPath)} && git checkout -B ${escapeShell(prBranchName)} ${escapeShell(prRemote)}/${escapeShell(prBranchName)}`
              );
              logger.info(`✅ Reset branch to remote: ${prBranchName}`);
            }
          } else {
            // Branch doesn't exist, create it with tracking
            await execCommand(
              `cd ${escapeShell(snapshotPath)} && git checkout -b ${escapeShell(prBranchName)} ${escapeShell(prRemote)}/${escapeShell(prBranchName)}`
            );
            logger.info(`✅ Created and checked out new branch: ${prBranchName}`);
          }
          
          logger.info(`✅ Fallback: Worktree created on base branch, then checked out PR branch`);
        } else {
          // Re-throw other errors
          throw error;
        }
      }

// Link shared directories to avoid duplicating heavy folders
      await this.linkSharedDirs(snapshotPath);

      // Install dependencies fresh (no symlinked node_modules)
      await installDependencies(snapshotPath);

      // Run workspace init commands if any are configured
      const baseRepoPath = await this.getBaseRepoPath();
      const initCommands = await getWorkspaceInitCommands(baseRepoPath);
      if (initCommands.length > 0) {
        logger.info(`🚀 Running workspace init commands...`);
        const success = await runWorkspaceInitCommands(snapshotPath, initCommands);
        if (!success) {
          logger.error(`❌ Workspace init commands failed, but continuing...`);
        }
      }

      // Verify worktree was created
      const files = await fs.readdir(snapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: PR snapshot worktree creation failed! No files in worktree: ${snapshotPath}`);
      }
      logger.info(`✅ PR snapshot worktree verified: ${files.length} items`);

      // Ensure MCP workspace files exist so agent can use MCP tools
      await ensureMCPWorkspaceFiles(snapshotPath);

      logger.info(`✅ Optimized PR snapshot workspace created: ${snapshotPath}`);
      return snapshotPath;
    } catch (e) {
      logger.error('❌ Error creating PR snapshot workspace:', e);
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

  private async linkSharedDirs(snapshotPath: string, baseRepoPathOverride?: string): Promise<void> {
    const baseRepoPath = baseRepoPathOverride ?? await this.getBaseRepoPath();
    // Don't symlink node_modules — install fresh per workspace to avoid build errors
    const sharedDirs = ['.cache'];

    for (const dir of sharedDirs) {
      const source = join(baseRepoPath, dir);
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
        logger.info(`🔗 Linked ${dir} → ${source}`);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(`⚠️ Could not link ${dir}: ${message}`);
      }
    }

    const opencodeSource = join(baseRepoPath, '.opencode');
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
          logger.warn(`⚠️ Could not link .opencode/${entry.name}: ${message}`);
        }
      }
      logger.info(`🔗 Linked .opencode contents (excluding snapshots)`);
    } catch {
      // .opencode doesn't exist; skip
    }
  }
}

// Export singleton instance
export const workspaceSnapshot = new WorkspaceSnapshotService();
