/**
 * Context Pack Activities
 * Temporal activities for building compact task context packs
 */
 
import { contextPackService } from '../../services/context-pack.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import { logger } from '../../utils/logger.js';
 
export async function buildContextPackActivity(input: {
  workspacePath: string;
  taskId: string;
  agentId: string;
  agentType?: string;
  agentName?: string;
  basePrompt?: string;
}): Promise<{ prompt: string; pack: unknown; promptTokens?: number }> {
  const actualWorkspacePath = mapWorkspacePath(input.workspacePath);
  const result = await contextPackService.buildContextPack({
    workspacePath: actualWorkspacePath,
    taskId: input.taskId,
    agentId: input.agentId,
    agentType: input.agentType,
    agentName: input.agentName,
    basePrompt: input.basePrompt,
  });

  logger.info(`📊 Context pack token usage: taskId=${input.taskId} tokens=${result.promptTokens} chars=${result.prompt.length}`);
 
  return {
    prompt: result.prompt,
    pack: result.pack,
    promptTokens: result.promptTokens,
  };
}

