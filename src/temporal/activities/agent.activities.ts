/**
 * Agent Activities
 * Temporal activities for agent operations
 */

import { logger } from '../../utils/logger.js';
import { agentRuntimeRouter } from '../../services/agent-runtime-router.service.js';
import { agentService } from '../../services/agent.service.js';
import { Task } from '../../database/repositories/task.repository.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import { modelRoutingService, type ModelStage } from '../../services/model-routing.service.js';

/**
 * Spawn agent process
 */
export async function spawnAgentActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
    mode?: 'plan' | 'ask';
    model?: string;
    modelStage?: ModelStage;
  }
): Promise<{
  sessionId: string | null;
  processId: number;
}> {
  try {
    // spawnAgentActivity delegates through the router using a lightweight path:
    // opencode does not have a separate "spawn without collect" mode, so we use
    // the cursor service directly here for backward-compat session tracking.
    // Runtime selection is applied in getAgentResponseActivity (the main execution path).
    const { cursorAgentService } = await import('../../services/cursor-agent.service.js');
    const result = await cursorAgentService.spawnAgent(prompt, workspacePath, {
      resumeSessionId: options?.resumeSessionId,
      mode: options?.mode,
      model: options?.model || (options?.modelStage ? modelRoutingService.route(options.modelStage).model : undefined),
    });

    return {
      sessionId: result.sessionId,
      processId: result.process.pid || 0,
    };
  } catch (error: unknown) {
    const err = new Error(`Failed to spawn agent: ${(error as Error).message}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/** Result of getAgentResponseActivity: text and optional sessionId from agent stream */
export type GetAgentResponseResult = string | { text: string; sessionId?: string };

/**
 * Get agent response (spawn and collect).
 * When the agent stream emits session_id, the result includes sessionId so workflows
 * can use the actual Cursor session ID (e.g. for connectSessionToIssueActivity).
 * modelStage routes via model-routing.service (triage, planning, coding, review, planValidation).
 */
export async function getAgentResponseActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
    timeout?: number;
    mode?: 'plan' | 'ask';
    model?: string;
    modelStage?: ModelStage;
    taskId?: string;
  }
): Promise<GetAgentResponseResult> {
  const startTime = Date.now();
  logger.info('🚀 [Activity] Starting agent execution...');
  logger.info(`   Workspace path (received by activity): ${workspacePath}`);
  logger.info(`   Workspace contains 'agent_': ${workspacePath.includes('agent_')}`);
  logger.info(`   Prompt length: ${prompt.length} characters`);
  logger.info(`   Timeout: ${options?.timeout ? `${options.timeout / 1000}s` : 'default'}`);
  logger.info(`   Resume session: ${options?.resumeSessionId || 'none'}`);
    logger.info(`   Model stage: ${options?.modelStage || 'n/a'}`);
  logger.info(`   Task ID: ${options?.taskId || 'none'}`);
  logger.info(`   Status: AGENT_STARTING`);
  
  try {
    logger.info('⏳ [Activity] Agent is now running and processing the task...');
    logger.info(`   Status: AGENT_RUNNING`);
    logger.info(`   Start time: ${new Date().toISOString()}`);
    
    const resolvedModel =
      options?.model ||
      (options?.modelStage ? modelRoutingService.route(options.modelStage).model : undefined);

    const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(
      prompt,
      workspacePath,
      {
        ...options,
        stage: options?.modelStage,
        model: resolvedModel,
        taskId: options?.taskId,
      }
    );
    
    const responseText = typeof response === 'string' ? response : response.text;
    const sessionId = typeof response === 'object' && 'sessionId' in response ? response.sessionId : undefined;
    
    const duration = Date.now() - startTime;
    logger.info('✅ [Activity] Agent execution completed successfully');
    logger.info(`   Status: AGENT_COMPLETED`);
    logger.info(`   End time: ${new Date().toISOString()}`);
    logger.info(`   Duration: ${Math.round(duration / 1000)}s`);
    logger.info(`   Response length: ${responseText?.length || 0} characters`);
    if (sessionId) {
      logger.info(`   Session ID from stream: ${sessionId}`);
    }
    
    if (sessionId !== undefined) {
      return { text: responseText, sessionId };
    }
    return responseText;
  } catch (error: unknown) {
    const duration = Date.now() - startTime;
    logger.error('❌ [Activity] Agent execution failed');
    logger.error(`   Status: AGENT_FAILED`);
    logger.error(`   Error: ${(error as Error).message}`);
    logger.error(`   Duration before failure: ${Math.round(duration / 1000)}s`);
    const err = new Error(`Failed to get agent response: ${(error as Error).message}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/**
 * Match agent to task
 */
export async function matchAgentToTaskActivity(
  workspacePath: string,
  task: Task
): Promise<{
  agentId: string | null;
  score: number;
  reason: string;
  agent?: unknown;
}> {
  logger.info('🔍 [Activity] Matching agent to task...');
  logger.info(`   Task ID: ${task.id}`);
  logger.info(`   Task title: ${task.title}`);
  logger.info(`   Files to modify: ${task.filesToModify?.length || 0}`);
  logger.info(`   Status: MATCHING_AGENT`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const result = await agentService.matchAgentToTask(actualWorkspacePath, task);
    const agentId = result.agent?.id || null;
    
    // Debug: log if agent exists but id is missing
    if (result.agent && !agentId) {
      logger.warn('⚠️ Agent matched but id is missing:', {
        agent: result.agent,
        hasId: !!result.agent.id,
        keys: Object.keys(result.agent),
      });
    }
    
    if (agentId) {
      logger.info('✅ [Activity] Agent matched successfully');
      logger.info(`   Agent ID: ${agentId}`);
      logger.info(`   Agent name: ${result.agent?.name || 'Unknown'}`);
      logger.info(`   Agent type: ${result.agent?.type || 'Unknown'}`);
      logger.info(`   Match score: ${result.score}`);
      logger.info(`   Reason: ${result.reason}`);
      logger.info(`   Status: AGENT_MATCHED`);
    } else {
      logger.info('❌ [Activity] No suitable agent found');
      logger.info(`   Reason: ${result.reason}`);
      logger.info(`   Score: ${result.score}`);
      logger.info(`   Status: NO_AGENT_FOUND`);
    }
    
    return {
      agentId,
      score: result.score,
      reason: result.reason,
      agent: result.agent || undefined,
    };
  } catch (error: unknown) {
    logger.error('❌ [Activity] Agent matching failed');
    logger.error(`   Error: ${(error as Error).message}`);
    logger.error(`   Status: MATCHING_FAILED`);
    const err = new Error(`Failed to match agent: ${(error as Error).message}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}

/**
 * Get agent by type
 */
export async function getAgentByTypeActivity(
  workspacePath: string,
  agentType: string
): Promise<unknown> {
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await agentService.getAgentByType(actualWorkspacePath, agentType);
  } catch (error: unknown) {
    const err = new Error(`Failed to get agent: ${(error as Error).message}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}
