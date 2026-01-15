/**
 * Agent Activities
 * Temporal activities for agent operations
 */

import { cursorAgentService } from '../../services/cursor-agent.service';
import { agentService } from '../../services/agent.service';
import { Task } from '../../database/repositories/task.repository';

/**
 * Spawn agent process
 */
export async function spawnAgentActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
  }
): Promise<{
  sessionId: string | null;
  processId: number;
}> {
  try {
    const result = await cursorAgentService.spawnAgent(prompt, workspacePath, {
      resumeSessionId: options?.resumeSessionId,
    });

    return {
      sessionId: result.sessionId,
      processId: result.process.pid || 0,
    };
  } catch (error: any) {
    throw new Error(`Failed to spawn agent: ${error.message}`);
  }
}

/**
 * Get agent response (spawn and collect)
 */
export async function getAgentResponseActivity(
  prompt: string,
  workspacePath: string,
  options?: {
    resumeSessionId?: string;
    timeout?: number;
  }
): Promise<string> {
  try {
    return await cursorAgentService.spawnAgentAndCollectResponse(
      prompt,
      workspacePath,
      options
    );
  } catch (error: any) {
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
}> {
  try {
    const result = await agentService.matchAgentToTask(workspacePath, task);
    return {
      agentId: result.agent?.id || null,
      score: result.score,
      reason: result.reason,
    };
  } catch (error: any) {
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
    return await agentService.getAgentByType(workspacePath, agentType);
  } catch (error: any) {
    throw new Error(`Failed to get agent: ${error.message}`);
  }
}
