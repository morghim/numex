/**
 * Agent Workspace Activities
 * Temporal activities for agent workspace management
 */

import { agentWorkspaceService } from '../../services/agent-workspace.service';

/**
 * Create agent-specific workspace
 */
export async function createAgentWorkspaceActivity(
  originalWorkspacePath: string,
  agentId: string,
  agentType: string,
  taskId: string,
  sessionId?: string
): Promise<string> {
  try {
    return await agentWorkspaceService.createAgentWorkspace(
      originalWorkspacePath,
      agentId,
      agentType,
      taskId,
      sessionId
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to create agent workspace: ${errorMessage}`);
  }
}

/**
 * Get agent workspace for task
 */
export async function getAgentWorkspaceActivity(
  projectWorkspacePath: string,
  agentId: string,
  taskId: string
): Promise<string | null> {
  try {
    return await agentWorkspaceService.getAgentWorkspace(
      projectWorkspacePath,
      agentId,
      taskId
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to get agent workspace: ${errorMessage}`);
  }
}

/**
 * Cleanup agent workspace
 */
export async function cleanupAgentWorkspaceActivity(
  workspacePath: string
): Promise<void> {
  try {
    await agentWorkspaceService.cleanupAgentWorkspace(workspacePath);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`Failed to cleanup agent workspace: ${errorMessage}`);
    // Don't throw - cleanup is not critical
  }
}

/**
 * List agent workspaces
 */
export async function listAgentWorkspacesActivity(
  projectWorkspacePath: string
): Promise<string[]> {
  try {
    return await agentWorkspaceService.listAgentWorkspaces(projectWorkspacePath);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to list agent workspaces: ${errorMessage}`);
  }
}
