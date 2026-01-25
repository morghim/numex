/**
 * Agent Workspace Activities
 * Temporal activities for agent workspace management
 */

import { agentWorkspaceService } from '../../services/agent-workspace.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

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
  console.log(`📦 [Activity] Creating agent workspace`);
  console.log(`   Task ID: ${taskId}`);
  console.log(`   Agent ID: ${agentId}`);
  console.log(`   Agent type: ${agentType}`);
  console.log(`   Session ID: ${sessionId || 'none'}`);
  console.log(`   Status: CREATING_WORKSPACE`);
  
  try {
    // Map workspace path for Docker container
    const mappedWorkspacePath = mapWorkspacePath(originalWorkspacePath);
    const workspacePath = await agentWorkspaceService.createAgentWorkspace(
      mappedWorkspacePath,
      agentId,
      agentType,
      taskId,
      sessionId
    );
    
    console.log(`✅ [Activity] Agent workspace created successfully`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Workspace path: ${workspacePath}`);
    console.log(`   Status: WORKSPACE_CREATED`);
    
    return workspacePath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to create agent workspace`);
    console.error(`   Task ID: ${taskId}`);
    console.error(`   Agent ID: ${agentId}`);
    console.error(`   Error: ${errorMessage}`);
    console.error(`   Status: WORKSPACE_CREATION_FAILED`);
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
  console.log(`🔍 [Activity] Getting agent workspace`);
  console.log(`   Task ID: ${taskId}`);
  console.log(`   Agent ID: ${agentId}`);
  console.log(`   Status: CHECKING_WORKSPACE`);
  
  try {
    // Map workspace path for Docker container
    const mappedWorkspacePath = mapWorkspacePath(projectWorkspacePath);
    const workspacePath = await agentWorkspaceService.getAgentWorkspace(
      mappedWorkspacePath,
      agentId,
      taskId
    );
    
    if (workspacePath) {
      console.log(`✅ [Activity] Existing workspace found`);
      console.log(`   Task ID: ${taskId}`);
      console.log(`   Workspace path: ${workspacePath}`);
      console.log(`   Status: WORKSPACE_FOUND`);
    } else {
      console.log(`ℹ️ [Activity] No existing workspace found`);
      console.log(`   Task ID: ${taskId}`);
      console.log(`   Status: NO_WORKSPACE_FOUND`);
    }
    
    return workspacePath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to get agent workspace`);
    console.error(`   Task ID: ${taskId}`);
    console.error(`   Agent ID: ${agentId}`);
    console.error(`   Error: ${errorMessage}`);
    console.error(`   Status: WORKSPACE_CHECK_FAILED`);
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
    // Map workspace path for Docker container
    const mappedWorkspacePath = mapWorkspacePath(projectWorkspacePath);
    return await agentWorkspaceService.listAgentWorkspaces(mappedWorkspacePath);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to list agent workspaces: ${errorMessage}`);
  }
}
