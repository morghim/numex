/**
 * Agent Activities
 * Temporal activities for agent operations
 */

import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { agentService } from '../../services/agent.service.js';
import { Task } from '../../database/repositories/task.repository.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Spawn agent process
 */
export async function spawnAgentActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
    mode?: 'plan' | 'ask';
  }
): Promise<{
  sessionId: string | null;
  processId: number;
}> {
  try {
    const result = await cursorAgentService.spawnAgent(prompt, workspacePath, {
      resumeSessionId: options?.resumeSessionId,
      mode: options?.mode,
    });

    return {
      sessionId: result.sessionId,
      processId: result.process.pid || 0,
    };
  } catch (error: any) {
    throw new Error(`Failed to spawn agent: ${error.message}`);
  }
}

/** Result of getAgentResponseActivity: text and optional sessionId from agent stream */
export type GetAgentResponseResult = string | { text: string; sessionId?: string };

/**
 * Get agent response (spawn and collect).
 * When the agent stream emits session_id, the result includes sessionId so workflows
 * can use the actual Cursor session ID (e.g. for connectSessionToIssueActivity).
 */
export async function getAgentResponseActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
    timeout?: number;
    mode?: 'plan' | 'ask';
    taskId?: string;
    projectWorkspacePath?: string; // Project workspace path for database operations
  }
): Promise<GetAgentResponseResult> {
  const startTime = Date.now();
  console.log('🚀 [Activity] Starting agent execution...');
  console.log(`   Workspace: ${workspacePath}`);
  console.log(`   Prompt length: ${prompt.length} characters`);
  console.log(`   Timeout: ${options?.timeout ? `${options.timeout / 1000}s` : 'default'}`);
  console.log(`   Resume session: ${options?.resumeSessionId || 'none'}`);
  console.log(`   Status: AGENT_STARTING`);
  
  try {
    console.log('⏳ [Activity] Agent is now running and processing the task...');
    console.log(`   Status: AGENT_RUNNING`);
    console.log(`   Start time: ${new Date().toISOString()}`);
    
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      prompt,
      workspacePath,
      {
        ...options,
        taskId: options?.taskId,
        projectWorkspacePath: options?.projectWorkspacePath, // Pass project workspace for database operations
      }
    );
    
    const responseText = typeof response === 'string' ? response : response.text;
    const sessionId = typeof response === 'object' && 'sessionId' in response ? response.sessionId : undefined;
    
    const duration = Date.now() - startTime;
    console.log('✅ [Activity] Agent execution completed successfully');
    console.log(`   Status: AGENT_COMPLETED`);
    console.log(`   End time: ${new Date().toISOString()}`);
    console.log(`   Duration: ${Math.round(duration / 1000)}s`);
    console.log(`   Response length: ${responseText?.length || 0} characters`);
    if (sessionId) {
      console.log(`   Session ID from stream: ${sessionId}`);
    }
    
    if (sessionId !== undefined) {
      return { text: responseText, sessionId };
    }
    return responseText;
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error('❌ [Activity] Agent execution failed');
    console.error(`   Status: AGENT_FAILED`);
    console.error(`   Error: ${error.message}`);
    console.error(`   Duration before failure: ${Math.round(duration / 1000)}s`);
    throw new Error(`Failed to get agent response: ${error.message}`);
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
  agent?: any;
}> {
  console.log('🔍 [Activity] Matching agent to task...');
  console.log(`   Task ID: ${task.id}`);
  console.log(`   Task title: ${task.title}`);
  console.log(`   Files to modify: ${task.filesToModify?.length || 0}`);
  console.log(`   Status: MATCHING_AGENT`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const result = await agentService.matchAgentToTask(actualWorkspacePath, task);
    const agentId = result.agent?.id || null;
    
    // Debug: log if agent exists but id is missing
    if (result.agent && !agentId) {
      console.warn('⚠️ Agent matched but id is missing:', {
        agent: result.agent,
        hasId: !!result.agent.id,
        keys: Object.keys(result.agent),
      });
    }
    
    if (agentId) {
      console.log('✅ [Activity] Agent matched successfully');
      console.log(`   Agent ID: ${agentId}`);
      console.log(`   Agent name: ${result.agent?.name || 'Unknown'}`);
      console.log(`   Agent type: ${result.agent?.type || 'Unknown'}`);
      console.log(`   Match score: ${result.score}`);
      console.log(`   Reason: ${result.reason}`);
      console.log(`   Status: AGENT_MATCHED`);
    } else {
      console.log('❌ [Activity] No suitable agent found');
      console.log(`   Reason: ${result.reason}`);
      console.log(`   Score: ${result.score}`);
      console.log(`   Status: NO_AGENT_FOUND`);
    }
    
    return {
      agentId,
      score: result.score,
      reason: result.reason,
      agent: result.agent || undefined,
    };
  } catch (error: any) {
    console.error('❌ [Activity] Agent matching failed');
    console.error(`   Error: ${error.message}`);
    console.error(`   Status: MATCHING_FAILED`);
    throw new Error(`Failed to match agent: ${error.message}`);
  }
}

/**
 * Get agent by type
 */
export async function getAgentByTypeActivity(
  workspacePath: string,
  agentType: string
): Promise<any> {
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await agentService.getAgentByType(actualWorkspacePath, agentType);
  } catch (error: any) {
    throw new Error(`Failed to get agent: ${error.message}`);
  }
}
