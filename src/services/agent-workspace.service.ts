/**
 * Agent Workspace Service
 * Manages agent-specific workspace snapshots using git worktrees
 * Each agent gets its own isolated workspace
 */

import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import * as path from 'path';
import { execCommand, escapeShell } from '../utils/shell.js';
import { execMaybeInSandbox } from '../utils/sandbox.js';
import { config } from '../config/index.js';
import { detectBuildStrategy } from '../temporal/activities/build-strategies/index.js';
import {
  createWorktree,
  removeWorktree,
  generateAgentBranchName,
  generateIssueBranchName,
  worktreeExists,
} from '../utils/git-worktree.js';


/**
 * Enable Corepack when package.json declares a packageManager field (e.g. "yarn@4.6.0").
 * This ensures the correct package manager version is used instead of the global one.
 */
async function enableCorepackIfNeeded(workspacePath: string): Promise<void> {
  try {
    const pkgRaw = await fs.readFile(path.join(workspacePath, 'package.json'), 'utf-8');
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
 * When sandbox builds are enabled, install runs inside the strategy's Docker image.
 */
async function installDependencies(workspacePath: string): Promise<void> {
  // Detect strategy for sandbox image resolution
  const detected = await detectBuildStrategy(workspacePath);
  const dockerImage = detected?.strategy.dockerImage?.(detected.context) ?? null;

  // Handle non-Node strategies (Flutter, PHP)
  if (detected && detected.strategy.name === 'flutter') {
    logger.info(`   📦 Installing Flutter dependencies`);
    try {
      await execMaybeInSandbox('flutter pub get', workspacePath, dockerImage, { allowNetwork: true });
      logger.info(`   ✅ Flutter dependencies installed`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`   ⚠️ flutter pub get failed (non-fatal): ${msg}`);
    }
    return;
  }

  if (detected && detected.strategy.name === 'composer') {
    logger.info(`   📦 Installing Composer dependencies`);
    try {
      await execMaybeInSandbox('composer install --no-interaction', workspacePath, dockerImage, { allowNetwork: true });
      logger.info(`   ✅ Composer dependencies installed`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`   ⚠️ composer install failed (non-fatal): ${msg}`);
    }
    return;
  }

  // Node.js path: check for package.json
  try {
    await fs.access(path.join(workspacePath, 'package.json'));
  } catch {
    logger.info(`   ⏭️ No package.json found, skipping dependency install`);
    return;
  }

  // Enable Corepack if packageManager field is present (e.g. yarn@4.x)
  await enableCorepackIfNeeded(workspacePath);

  // Detect package manager from lock files
  let installCmd = 'yarn install --frozen-lockfile';
  try {
    await fs.access(path.join(workspacePath, 'pnpm-lock.yaml'));
    installCmd = 'pnpm install --frozen-lockfile';
  } catch {
    try {
      await fs.access(path.join(workspacePath, 'package-lock.json'));
      installCmd = 'npm ci';
    } catch {
      // Default to yarn
    }
  }

  logger.info(`   📦 Installing dependencies: ${installCmd}`);
  try {
    await execMaybeInSandbox(installCmd, workspacePath, dockerImage, { allowNetwork: true });
    logger.info(`   ✅ Dependencies installed successfully`);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(`   ⚠️ Install failed with frozen lockfile, retrying without: ${msg}`);
    const fallbackCmd = installCmd
      .replace(' --frozen-lockfile', '')
      .replace(' ci', ' install');
    try {
      await execMaybeInSandbox(fallbackCmd, workspacePath, dockerImage, { allowNetwork: true });
      logger.info(`   ✅ Dependencies installed (fallback)`);
    } catch (fallbackError: unknown) {
      const fallbackMsg = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      logger.error(`   ❌ Dependency install failed: ${fallbackMsg}`);
    }
  }
}

export interface AgentWorkspace {
  agentId: string;
  agentType: string;
  taskId: string;
  workspacePath: string;
  sessionId: string | null;
  createdAt: Date;
}

export class AgentWorkspaceService {
  /**
   * Get the base directory for agent workspace snapshots.
   * 
   * CRITICAL: Agent workspaces must NEVER be placed inside the project root.
   * The Cursor CLI agent can navigate parent directories, so placing snapshots
   * inside the project (e.g., /workspaces/repo/.opencode/snapshots/) allows the
   * agent to traverse up and edit the project root — defeating workspace isolation.
   * 
   * Instead, we always use an external directory (config.snapshotsDir) which
   * is mounted as a separate volume in Docker (e.g., /app/workspace-snapshots/).
   */
  private getSnapshotsBaseDir(projectWorkspacePath: string): string {
    const resolvedProjectPath = path.resolve(projectWorkspacePath);
    const resolvedSnapshotsDir = path.resolve(config.snapshotsDir);
    const snapshotsRoot = resolvedSnapshotsDir.endsWith(path.sep)
      ? resolvedSnapshotsDir
      : `${resolvedSnapshotsDir}${path.sep}`;

    if (resolvedProjectPath.startsWith(snapshotsRoot)) {
      return path.join(config.snapshotsDir, 'agent-workspaces');
    }

    // Always use external snapshots directory to prevent agent from navigating
    // up to the project root. Extract repo name for organization.
    const repoName = path.basename(resolvedProjectPath);
    return path.join(config.snapshotsDir, repoName);
  }

  private async isGitRepo(dirPath: string): Promise<boolean> {
    try {
      await execCommand(`git -C ${escapeShell(dirPath)} rev-parse --git-dir`);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * When originalWorkspacePath is a snapshot (e.g. .../repo_issue295_temp_177), derive main project path.
   */
  private async resolveMainProjectPath(snapshotPath: string): Promise<string | null> {
    const base = path.basename(snapshotPath);
    const match = base.match(/^(.+)_issue\d+_temp_\d+$/);
    if (match) {
      const candidate = path.join(path.dirname(snapshotPath), match[1]);
      if (await this.isGitRepo(candidate)) return candidate;
    }
    const altMatch = snapshotPath.match(/^(.+)_issue\d+_temp_\d+$/);
    if (altMatch) {
      const candidate = altMatch[1];
      if (await this.isGitRepo(candidate)) return candidate;
    }
    return null;
  }

  /**
   * Create agent-specific workspace snapshot using git worktree
   */
  async createAgentWorkspace(
    originalWorkspacePath: string,
    agentId: string,
    agentType: string,
    taskId: string,
    sessionId?: string
  ): Promise<string> {
    // Create agent-specific snapshot directory
    const snapshotsBaseDir = this.getSnapshotsBaseDir(originalWorkspacePath);
    await fs.mkdir(snapshotsBaseDir, { recursive: true });

    // Generate workspace path: {repo}_agent_{agentId}_{taskId}_{sessionId}
    const repoName = path.basename(originalWorkspacePath);
    const timestamp = Date.now();
    const sessionPart = sessionId ? `_${sessionId.slice(-8)}` : '';
    const workspaceName = `${repoName}_agent_${agentType}_${agentId.slice(-8)}_${taskId.slice(-8)}${sessionPart}_${timestamp}`;
    const agentWorkspacePath = path.join(snapshotsBaseDir, workspaceName);

    // Check if worktree already exists
    if (await worktreeExists(agentWorkspacePath)) {
      logger.info(`📸 Agent workspace worktree already exists: ${agentWorkspacePath}`);
      return agentWorkspacePath;
    }

    if (snapshotsBaseDir.includes(path.join(config.snapshotsDir, 'agent-workspaces'))) {
      logger.info(`⚠️  Workspace is already a snapshot; using shared agent-workspaces directory`);
    }
    logger.info(`📸 Creating agent-specific workspace for ${agentType} agent...`);
    logger.info(`   Agent ID: ${agentId}`);
    logger.info(`   Task ID: ${taskId}`);
    logger.info(`   Workspace: ${agentWorkspacePath}`);

    // Determine base repo path
    // If originalWorkspacePath is already a worktree, we need to find the main repo
    let baseRepoPath = originalWorkspacePath;
    try {
      // Check if this is a worktree (has .git as a file)
      const gitPath = path.join(originalWorkspacePath, '.git');
      const gitStats = await fs.stat(gitPath);
      if (gitStats.isFile()) {
        // This is a worktree, read the gitdir to find main repo
        const gitdirContent = await fs.readFile(gitPath, 'utf-8');
        const gitdirMatch = gitdirContent.match(/^gitdir:\s*(.+)$/m);
        if (gitdirMatch) {
          // Extract main repo path from gitdir (format: /path/to/main/.git/worktrees/worktree-name)
          const worktreeGitDir = gitdirMatch[1].trim();
          const mainGitDir = path.dirname(path.dirname(worktreeGitDir));
          baseRepoPath = path.dirname(mainGitDir);
          logger.info(`   Detected worktree, using base repo: ${baseRepoPath}`);
        }
      }
    } catch {
      // Not a worktree or can't determine, use original path as base
    }

    // If baseRepoPath is not a git repo (e.g. snapshot path was passed), resolve main project path
    if (!(await this.isGitRepo(baseRepoPath))) {
      const mainPath = await this.resolveMainProjectPath(originalWorkspacePath);
      if (mainPath) {
        logger.info(`   Resolved main project path (snapshot was not a git repo): ${mainPath}`);
        baseRepoPath = mainPath;
      }
    }

    // Generate branch name for this agent workspace
    const branchName = generateAgentBranchName(repoName, agentType, agentId, taskId, timestamp);

    // Create worktree using git worktree
    logger.info(`📋 Creating git worktree...`);
    await createWorktree(baseRepoPath, agentWorkspacePath, branchName);

    // Link shared directories to avoid duplicating heavy folders
    await this.linkSharedDirs(originalWorkspacePath, agentWorkspacePath);

    // Install dependencies fresh (no symlinked node_modules)
    await installDependencies(agentWorkspacePath);

    // Verify workspace was created
    const files = await fs.readdir(agentWorkspacePath);
    if (files.length === 0) {
      throw new Error(`CRITICAL: Agent workspace creation failed! No files in workspace: ${agentWorkspacePath}`);
    }

    logger.info(`✅ Agent workspace created: ${agentWorkspacePath}`);
    logger.info(`   Files: ${files.length} items`);
    logger.info(`   Worktree branch: ${branchName}`);
    logger.info(`   Isolated workspace for agent: ${agentType}`);

    return agentWorkspacePath;
  }

  /** Escape special regex characters for use in RegExp */
  private escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Get agent workspace for a task and agent type.
   * One workspace per (task, agent type) so planner and coder (etc.) do not share workspaces.
   * Searches the primary (external) snapshots directory first, then falls back
   * to the legacy location inside the project root for backwards compatibility.
   */
  async getAgentWorkspace(
    projectWorkspacePath: string,
    agentId: string,
    agentType: string,
    taskId: string
  ): Promise<string | null> {
    const a8 = this.escapeRegex(agentId.slice(-8));
    const t8 = this.escapeRegex(taskId.slice(-8));
    const typeEsc = this.escapeRegex(agentType);
    const workspacePattern = new RegExp(`_agent_${typeEsc}_${a8}_${t8}(_|$)`);

    // 1. Search in the primary (external) snapshots directory
    const snapshotsDir = this.getSnapshotsBaseDir(projectWorkspacePath);
    try {
      const snapshots = await fs.readdir(snapshotsDir);
      const matchingWorkspace = snapshots.find(s => workspacePattern.test(s));
      if (matchingWorkspace) {
        return path.join(snapshotsDir, matchingWorkspace);
      }
    } catch {
      // Snapshots directory doesn't exist yet
    }

    // 2. Fallback: search legacy location inside project root (.opencode/snapshots)
    const legacyDir = path.join(path.resolve(projectWorkspacePath), '.opencode', 'snapshots');
    if (legacyDir !== snapshotsDir) {
      try {
        const legacySnapshots = await fs.readdir(legacyDir);
        const matchingLegacy = legacySnapshots.find(s => workspacePattern.test(s));
        if (matchingLegacy) {
          logger.warn(`⚠️  Found agent workspace in legacy location (inside project root): ${path.join(legacyDir, matchingLegacy)}`);
          return path.join(legacyDir, matchingLegacy);
        }
      } catch {
        // Legacy directory doesn't exist
      }
    }

    return null;
  }

  /**
   * Get existing workspace for an issue (one workspace per issue for all agents).
   * Directory name pattern: *_issue_<issueNum>_* or *_issue<issueNum>_*
   */
  async getWorkspaceForIssue(
    projectWorkspacePath: string,
    repo: string,
    issueNum: number
  ): Promise<string | null> {
    const issueEsc = this.escapeRegex(String(issueNum));
    const workspacePattern = new RegExp(`_issue_${issueEsc}_|_issue${issueEsc}_`);

    const snapshotsDir = this.getSnapshotsBaseDir(projectWorkspacePath);
    try {
      const snapshots = await fs.readdir(snapshotsDir);
      const matchingWorkspace = snapshots.find(s => workspacePattern.test(s));
      if (matchingWorkspace) {
        return path.join(snapshotsDir, matchingWorkspace);
      }
    } catch {
      // Snapshots directory doesn't exist yet
    }

    const legacyDir = path.join(path.resolve(projectWorkspacePath), '.opencode', 'snapshots');
    if (legacyDir !== snapshotsDir) {
      try {
        const legacySnapshots = await fs.readdir(legacyDir);
        const matchingLegacy = legacySnapshots.find(s => workspacePattern.test(s));
        if (matchingLegacy) {
          logger.warn(`⚠️  Found issue workspace in legacy location: ${path.join(legacyDir, matchingLegacy)}`);
          return path.join(legacyDir, matchingLegacy);
        }
      } catch {
        // Legacy directory doesn't exist
      }
    }

    return null;
  }

  /**
   * Create a single workspace for an issue (used by planning, fix, coding — all share this workspace).
   */
  async createWorkspaceForIssue(
    originalWorkspacePath: string,
    repo: string,
    issueNum: number
  ): Promise<string> {
    const snapshotsBaseDir = this.getSnapshotsBaseDir(originalWorkspacePath);
    await fs.mkdir(snapshotsBaseDir, { recursive: true });

    const repoName = path.basename(originalWorkspacePath);
    const timestamp = Date.now();
    const workspaceName = `${repoName}_issue_${issueNum}_${timestamp}`;
    const agentWorkspacePath = path.join(snapshotsBaseDir, workspaceName);

    if (await worktreeExists(agentWorkspacePath)) {
      logger.info(`📸 Issue workspace worktree already exists: ${agentWorkspacePath}`);
      return agentWorkspacePath;
    }

    logger.info(`📸 Creating issue workspace for repo#${issueNum}...`);
    logger.info(`   Workspace: ${agentWorkspacePath}`);

    let baseRepoPath = originalWorkspacePath;
    try {
      const gitPath = path.join(originalWorkspacePath, '.git');
      const gitStats = await fs.stat(gitPath);
      if (gitStats.isFile()) {
        const gitdirContent = await fs.readFile(gitPath, 'utf-8');
        const gitdirMatch = gitdirContent.match(/^gitdir:\s*(.+)$/m);
        if (gitdirMatch) {
          const worktreeGitDir = gitdirMatch[1].trim();
          const mainGitDir = path.dirname(path.dirname(worktreeGitDir));
          baseRepoPath = path.dirname(mainGitDir);
          logger.info(`   Detected worktree, using base repo: ${baseRepoPath}`);
        }
      }
    } catch {
      // Not a worktree
    }

    if (!(await this.isGitRepo(baseRepoPath))) {
      const mainPath = await this.resolveMainProjectPath(originalWorkspacePath);
      if (mainPath) {
        baseRepoPath = mainPath;
      }
    }

    const branchName = generateIssueBranchName(repoName, issueNum, timestamp);
    logger.info(`📋 Creating git worktree...`);
    await createWorktree(baseRepoPath, agentWorkspacePath, branchName);
    await this.linkSharedDirs(originalWorkspacePath, agentWorkspacePath);
    await installDependencies(agentWorkspacePath);

    const files = await fs.readdir(agentWorkspacePath);
    if (files.length === 0) {
      throw new Error(`CRITICAL: Issue workspace creation failed! No files in workspace: ${agentWorkspacePath}`);
    }

    logger.info(`✅ Issue workspace created: ${agentWorkspacePath}`);
    return agentWorkspacePath;
  }

  /**
   * Get or create the single workspace for an issue. All agents (planning, fix, coding) use this workspace.
   */
  async getOrCreateWorkspaceForIssue(
    originalWorkspacePath: string,
    repo: string,
    issueNum: number
  ): Promise<string> {
    const existing = await this.getWorkspaceForIssue(originalWorkspacePath, repo, issueNum);
    if (existing) {
      logger.info(`✅ Using existing issue workspace: ${existing}`);
      return existing;
    }
    return this.createWorkspaceForIssue(originalWorkspacePath, repo, issueNum);
  }

  /**
   * Safety check: refuse to delete a path that looks like a real project workspace.
   */
  private async isSafeToDelete(targetPath: string): Promise<boolean> {
    const resolved = path.resolve(targetPath);

    // Never delete root-level or very short paths
    if (resolved === '/' || resolved.split(path.sep).filter(Boolean).length < 2) {
      logger.error(`🛡️ SAFETY: Refusing to delete root-level path: ${resolved}`);
      return false;
    }

    // Never delete the configured workspace path
    const configWorkspace = path.resolve(config.workspacePath);
    if (resolved === configWorkspace) {
      logger.error(`🛡️ SAFETY: Refusing to delete config workspace: ${resolved}`);
      return false;
    }

    // Check if this is a real git repo (has .git as a directory, not a file)
    try {
      const gitPath = path.join(resolved, '.git');
      const gitStat = await fs.stat(gitPath);
      if (gitStat.isDirectory()) {
        logger.error(`🛡️ SAFETY: Refusing to delete real git repo (has .git directory): ${resolved}`);
        return false;
      }
    } catch {
      // .git doesn't exist — not a git repo, safe to proceed
    }

    return true;
  }

  /**
   * Remove known symlinks (node_modules, .cache) before recursive deletion
   * to prevent following them into real shared directories.
   */
  private async unlinkSymlinksBeforeDelete(dirPath: string): Promise<void> {
    const knownSymlinkDirs = ['node_modules', '.cache'];
    for (const dir of knownSymlinkDirs) {
      const target = path.join(dirPath, dir);
      try {
        const stat = await fs.lstat(target);
        if (stat.isSymbolicLink()) {
          await fs.unlink(target);
          logger.info(`🔗 Unlinked symlink before delete: ${target}`);
        }
      } catch {
        // Doesn't exist — skip
      }
    }
  }

  /**
   * Cleanup agent workspace
   * Uses git worktree remove for proper cleanup
   */
  async cleanupAgentWorkspace(workspacePath: string): Promise<void> {
    try {
      logger.info(`🧹 Cleaning up agent workspace: ${workspacePath}`);

      // Safety check: refuse to delete project workspaces
      if (!(await this.isSafeToDelete(workspacePath))) {
        logger.error(`🛡️ BLOCKED: cleanupAgentWorkspace refusing to delete: ${workspacePath}`);
        return;
      }
      
      // Determine base repo path
      let baseRepoPath = workspacePath;
      try {
        // Check if this is a worktree (has .git as a file)
        const gitPath = path.join(workspacePath, '.git');
        const gitStats = await fs.stat(gitPath);
        if (gitStats.isFile()) {
          // This is a worktree, read the gitdir to find main repo
          const gitdirContent = await fs.readFile(gitPath, 'utf-8');
          const gitdirMatch = gitdirContent.match(/^gitdir:\s*(.+)$/m);
          if (gitdirMatch) {
            // Extract main repo path from gitdir
            const worktreeGitDir = gitdirMatch[1].trim();
            const mainGitDir = path.dirname(path.dirname(worktreeGitDir));
            baseRepoPath = path.dirname(mainGitDir);
          }
        } else {
          // Not a worktree, use config workspace path
          baseRepoPath = config.workspacePath;
        }
      } catch {
        // Fallback to config workspace path
        baseRepoPath = config.workspacePath;
      }

      // Unlink symlinks before deletion to protect shared directories
      await this.unlinkSymlinksBeforeDelete(workspacePath);

      // Use git worktree remove for proper cleanup
      await removeWorktree(baseRepoPath, workspacePath);
      
      logger.info(`✅ Agent workspace cleaned up`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.warn(`⚠️  Failed to cleanup agent workspace: ${errorMessage}`);
      // Don't throw - cleanup failures shouldn't break the flow
    }
  }

  /**
   * List all agent workspaces for a project
   */
  async listAgentWorkspaces(projectWorkspacePath: string): Promise<string[]> {
    const snapshotsDir = this.getSnapshotsBaseDir(projectWorkspacePath);
    
    try {
      const snapshots = await fs.readdir(snapshotsDir);
      // Filter for agent workspaces (contain "agent_" in name)
      return snapshots
        .filter(s => s.includes('_agent_'))
        .map(s => path.join(snapshotsDir, s));
    } catch {
      return [];
    }
  }

  /**
   * Get workspace info
   */
  async getWorkspaceInfo(workspacePath: string): Promise<{
    exists: boolean;
    fileCount: number;
    size: number;
  }> {
    try {
      await fs.access(workspacePath);
      const files = await fs.readdir(workspacePath);
      
      // Calculate approximate size
      let totalSize = 0;
      const getSize = async (dir: string): Promise<number> => {
        let size = 0;
        try {
          const entries = await fs.readdir(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              size += await getSize(fullPath);
            } else {
              const stats = await fs.stat(fullPath);
              size += stats.size;
            }
          }
        } catch {
          // Ignore errors
        }
        return size;
      };

      totalSize = await getSize(workspacePath);

      return {
        exists: true,
        fileCount: files.length,
        size: totalSize,
      };
    } catch {
      return {
        exists: false,
        fileCount: 0,
        size: 0,
      };
    }
  }

  private async linkSharedDirs(originalWorkspacePath: string, agentWorkspacePath: string): Promise<void> {
    // Don't symlink node_modules — install fresh per workspace to avoid build errors
    const sharedDirs = ['.cache'];

    for (const dir of sharedDirs) {
      const source = path.join(originalWorkspacePath, dir);
      const destination = path.join(agentWorkspacePath, dir);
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
        logger.warn(`⚠️  Failed to link ${dir}: ${message}`);
      }
    }

    const opencodeSource = path.join(originalWorkspacePath, '.opencode');
    const opencodeDestination = path.join(agentWorkspacePath, '.opencode');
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
          logger.warn(`⚠️  Failed to link .opencode/${entry.name}: ${message}`);
        }
      }
      logger.info(`🔗 Linked .opencode contents (excluding snapshots)`);
    } catch {
      // .opencode doesn't exist; skip
    }
  }
}

export const agentWorkspaceService = new AgentWorkspaceService();
