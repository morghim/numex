/**
 * Agent Workspace Service
 * Manages agent-specific workspace snapshots using git worktrees
 * Each agent gets its own isolated workspace
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execCommand } from '../utils/shell.js';
import { config } from '../config/index.js';
import {
  createWorktree,
  removeWorktree,
  generateAgentBranchName,
  worktreeExists,
} from '../utils/git-worktree.js';

export interface AgentWorkspace {
  agentId: string;
  agentType: string;
  taskId: string;
  workspacePath: string;
  sessionId: string | null;
  createdAt: Date;
}

export class AgentWorkspaceService {
  private getSnapshotsBaseDir(projectWorkspacePath: string): string {
    const resolvedProjectPath = path.resolve(projectWorkspacePath);
    const resolvedSnapshotsDir = path.resolve(config.snapshotsDir);
    const snapshotsRoot = resolvedSnapshotsDir.endsWith(path.sep)
      ? resolvedSnapshotsDir
      : `${resolvedSnapshotsDir}${path.sep}`;

    if (resolvedProjectPath.startsWith(snapshotsRoot)) {
      return path.join(config.snapshotsDir, 'agent-workspaces');
    }

    return path.join(projectWorkspacePath, '.opencode', 'snapshots');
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
      console.log(`📸 Agent workspace worktree already exists: ${agentWorkspacePath}`);
      return agentWorkspacePath;
    }

    if (snapshotsBaseDir.includes(path.join(config.snapshotsDir, 'agent-workspaces'))) {
      console.log(`⚠️  Workspace is already a snapshot; using shared agent-workspaces directory`);
    }
    console.log(`📸 Creating agent-specific workspace for ${agentType} agent...`);
    console.log(`   Agent ID: ${agentId}`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Workspace: ${agentWorkspacePath}`);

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
          console.log(`   Detected worktree, using base repo: ${baseRepoPath}`);
        }
      }
    } catch {
      // Not a worktree or can't determine, use original path as base
    }

    // Generate branch name for this agent workspace (new local branch, not a remote branch)
    const branchName = generateAgentBranchName(repoName, agentType, agentId, taskId, timestamp);

    // Create worktree using createWorktree (not createWorktreeOnRemoteBranch): agent workspaces
    // use a new local branch; createWorktreeOnRemoteBranch is for existing remote branches (e.g. PR).
    console.log(`📋 Creating git worktree...`);
    await createWorktree(baseRepoPath, agentWorkspacePath, branchName);

    // Link shared directories to avoid duplicating heavy folders
    await this.linkSharedDirs(originalWorkspacePath, agentWorkspacePath);

    // Verify workspace was created
    const files = await fs.readdir(agentWorkspacePath);
    if (files.length === 0) {
      throw new Error(`CRITICAL: Agent workspace creation failed! No files in workspace: ${agentWorkspacePath}`);
    }

    console.log(`✅ Agent workspace created: ${agentWorkspacePath}`);
    console.log(`   Files: ${files.length} items`);
    console.log(`   Worktree branch: ${branchName}`);
    console.log(`   Isolated workspace for agent: ${agentType}`);

    return agentWorkspacePath;
  }

  /**
   * Get agent workspace for a task
   */
  async getAgentWorkspace(
    projectWorkspacePath: string,
    agentId: string,
    taskId: string
  ): Promise<string | null> {
    const snapshotsDir = this.getSnapshotsBaseDir(projectWorkspacePath);
    
    try {
      const snapshots = await fs.readdir(snapshotsDir);
      // Find workspace matching agent and task
      const workspacePattern = new RegExp(`agent_.*_${agentId.slice(-8)}.*_${taskId.slice(-8)}`);
      const matchingWorkspace = snapshots.find(s => workspacePattern.test(s));
      
      if (matchingWorkspace) {
        return path.join(snapshotsDir, matchingWorkspace);
      }
    } catch {
      // Snapshots directory doesn't exist
    }

    return null;
  }

  /**
   * Cleanup agent workspace
   * Uses git worktree remove for proper cleanup
   */
  async cleanupAgentWorkspace(workspacePath: string): Promise<void> {
    try {
      console.log(`🧹 Cleaning up agent workspace: ${workspacePath}`);
      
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

      // Use git worktree remove for proper cleanup
      await removeWorktree(baseRepoPath, workspacePath);
      
      console.log(`✅ Agent workspace cleaned up`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  Failed to cleanup agent workspace: ${errorMessage}`);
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
    const sharedDirs = ['node_modules', '.cache'];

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
        console.log(`🔗 Linked ${dir} → ${source}`);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`⚠️  Failed to link ${dir}: ${message}`);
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
          console.warn(`⚠️  Failed to link .opencode/${entry.name}: ${message}`);
        }
      }
      console.log(`🔗 Linked .opencode contents (excluding snapshots)`);
    } catch {
      // .opencode doesn't exist; skip
    }
  }
}

export const agentWorkspaceService = new AgentWorkspaceService();
