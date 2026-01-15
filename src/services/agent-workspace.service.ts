/**
 * Agent Workspace Service
 * Manages agent-specific workspace snapshots
 * Each agent gets its own isolated workspace
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execCommand } from '../utils/shell';
import { workspaceSnapshot } from './workspace-snapshot';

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
   * Create agent-specific workspace snapshot
   */
  async createAgentWorkspace(
    originalWorkspacePath: string,
    agentId: string,
    agentType: string,
    taskId: string,
    sessionId?: string
  ): Promise<string> {
    // Create agent-specific snapshot directory
    const snapshotsBaseDir = path.join(originalWorkspacePath, '.opencode', 'snapshots');
    await fs.mkdir(snapshotsBaseDir, { recursive: true });

    // Generate workspace path: {repo}_agent_{agentId}_{taskId}_{sessionId}
    const repoName = path.basename(originalWorkspacePath);
    const timestamp = Date.now();
    const sessionPart = sessionId ? `_${sessionId.slice(-8)}` : '';
    const workspaceName = `${repoName}_agent_${agentType}_${agentId.slice(-8)}_${taskId.slice(-8)}${sessionPart}_${timestamp}`;
    const agentWorkspacePath = path.join(snapshotsBaseDir, workspaceName);

    // Check if workspace already exists
    try {
      await fs.access(agentWorkspacePath);
      console.log(`📸 Agent workspace already exists: ${agentWorkspacePath}`);
      return agentWorkspacePath;
    } catch {
      // Workspace doesn't exist, create it
    }

    console.log(`📸 Creating agent-specific workspace for ${agentType} agent...`);
    console.log(`   Agent ID: ${agentId}`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Workspace: ${agentWorkspacePath}`);

    // Copy original workspace to agent workspace
    console.log(`📋 Copying workspace files...`);
    const copyCmd = `rsync -a --exclude='.git' --exclude='node_modules' --exclude='.opencode' "${originalWorkspacePath}/" "${agentWorkspacePath}/"`;
    await execCommand(copyCmd);
    console.log(`✅ Workspace files copied`);

    // Copy .git directory if it exists
    const gitPath = path.join(originalWorkspacePath, '.git');
    try {
      await fs.access(gitPath);
      const gitCopyCmd = `cp -r "${gitPath}" "${path.join(agentWorkspacePath, '.git')}"`;
      await execCommand(gitCopyCmd);
      console.log(`✅ .git directory copied`);
    } catch {
      console.log(`ℹ️  No .git directory to copy`);
    }

    // Verify workspace was created
    const files = await fs.readdir(agentWorkspacePath);
    if (files.length === 0) {
      throw new Error(`CRITICAL: Agent workspace creation failed! No files in workspace: ${agentWorkspacePath}`);
    }

    console.log(`✅ Agent workspace created: ${agentWorkspacePath}`);
    console.log(`   Files: ${files.length} items`);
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
    const snapshotsDir = path.join(projectWorkspacePath, '.opencode', 'snapshots');
    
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
   */
  async cleanupAgentWorkspace(workspacePath: string): Promise<void> {
    try {
      console.log(`🧹 Cleaning up agent workspace: ${workspacePath}`);
      await fs.rm(workspacePath, { recursive: true, force: true });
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
    const snapshotsDir = path.join(projectWorkspacePath, '.opencode', 'snapshots');
    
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
}

export const agentWorkspaceService = new AgentWorkspaceService();
