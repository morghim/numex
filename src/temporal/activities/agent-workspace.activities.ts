/**
 * Agent Workspace Activities
 * Temporal activities for agent workspace management
 */

import { logger } from '../../utils/logger.js';
import { agentWorkspaceService } from '../../services/agent-workspace.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import { errorWithCause } from '../../utils/error-with-cause.js';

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
  logger.info(`📦 [Activity] Creating agent workspace`);
  logger.info(`   Task ID: ${taskId}`);
  logger.info(`   Agent ID: ${agentId}`);
  logger.info(`   Agent type: ${agentType}`);
  logger.info(`   Session ID: ${sessionId || 'none'}`);
  logger.info(`   Original workspace path (input): ${originalWorkspacePath}`);
  logger.info(`   Status: CREATING_WORKSPACE`);
  
  try {
    // Map workspace path for Docker container
    const mappedWorkspacePath = mapWorkspacePath(originalWorkspacePath);
    logger.info(`   Mapped workspace path: ${mappedWorkspacePath}`);
    logger.info(`   Path changed by mapping: ${mappedWorkspacePath !== originalWorkspacePath}`);
    
    const workspacePath = await agentWorkspaceService.createAgentWorkspace(
      mappedWorkspacePath,
      agentId,
      agentType,
      taskId,
      sessionId
    );
    
    logger.info(`✅ [Activity] Agent workspace created successfully`);
    logger.info(`   Task ID: ${taskId}`);
    logger.info(`   Original path (input): ${originalWorkspacePath}`);
    logger.info(`   Mapped path: ${mappedWorkspacePath}`);
    logger.info(`   Created workspace path (output): ${workspacePath}`);
    logger.info(`   Output equals input: ${workspacePath === originalWorkspacePath}`);
    logger.info(`   Output equals mapped: ${workspacePath === mappedWorkspacePath}`);
    logger.info(`   Status: WORKSPACE_CREATED`);
    
    return workspacePath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to create agent workspace`);
    logger.error(`   Task ID: ${taskId}`);
    logger.error(`   Agent ID: ${agentId}`);
    logger.error(`   Error: ${errorMessage}`);
    logger.error(`   Status: WORKSPACE_CREATION_FAILED`);
    const err = new Error(`Failed to create agent workspace: ${errorMessage}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/**
 * Get agent workspace for task and agent type (legacy; prefer getOrCreateWorkspaceForIssueActivity when repo+issue exist).
 */
export async function getAgentWorkspaceActivity(
  projectWorkspacePath: string,
  agentId: string,
  agentType: string,
  taskId: string
): Promise<string | null> {
  logger.info(`🔍 [Activity] Getting agent workspace`);
  logger.info(`   Task ID: ${taskId}`);
  logger.info(`   Agent ID: ${agentId}`);
  logger.info(`   Agent type: ${agentType}`);
  logger.info(`   Project workspace path (input): ${projectWorkspacePath}`);
  logger.info(`   Status: CHECKING_WORKSPACE`);

  try {
    const mappedWorkspacePath = mapWorkspacePath(projectWorkspacePath);
    const workspacePath = await agentWorkspaceService.getAgentWorkspace(
      mappedWorkspacePath,
      agentId,
      agentType,
      taskId
    );

    if (workspacePath) {
      logger.info(`✅ [Activity] Existing workspace found`);
      logger.info(`   Found workspace path (output): ${workspacePath}`);
      logger.info(`   Status: WORKSPACE_FOUND`);
    } else {
      logger.info(`ℹ️ [Activity] No existing workspace found`);
      logger.info(`   Status: NO_WORKSPACE_FOUND`);
    }

    return workspacePath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get agent workspace: ${errorMessage}`);
    const err = new Error(`Failed to get agent workspace: ${errorMessage}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/**
 * Get or create the single workspace for an issue. One workspace per issue for planning, fix, and coding.
 */
export async function getOrCreateWorkspaceForIssueActivity(
  originalWorkspacePath: string,
  repo: string,
  issueNum: number
): Promise<string> {
  logger.info(`📁 [Activity] Get or create workspace for issue`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   Issue: #${issueNum}`);
  logger.info(`   Original workspace path: ${originalWorkspacePath}`);

  try {
    const mappedWorkspacePath = mapWorkspacePath(originalWorkspacePath);
    const workspacePath = await agentWorkspaceService.getOrCreateWorkspaceForIssue(
      mappedWorkspacePath,
      repo,
      issueNum
    );
    logger.info(`✅ [Activity] Issue workspace: ${workspacePath}`);
    return workspacePath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get or create issue workspace: ${errorMessage}`);
    const err = new Error(`Failed to get or create issue workspace: ${errorMessage}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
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
    logger.warn(`Failed to cleanup agent workspace: ${errorMessage}`);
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
    const err = new Error(`Failed to list agent workspaces: ${errorMessage}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}
