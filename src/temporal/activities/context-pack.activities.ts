/**
 * Context Pack Activities
 * Temporal activities for building compact task context packs
 */
 
import { contextPackService } from '../../services/context-pack.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
 
export async function buildContextPackActivity(input: {
  workspacePath: string;
  taskId: string;
  agentId: string;
  agentType?: string;
  agentName?: string;
  basePrompt?: string;
}): Promise<{ prompt: string; pack: unknown }> {
  const actualWorkspacePath = mapWorkspacePath(input.workspacePath);
  const result = await contextPackService.buildContextPack({
    workspacePath: actualWorkspacePath,
    taskId: input.taskId,
    agentId: input.agentId,
    agentType: input.agentType,
    agentName: input.agentName,
    basePrompt: input.basePrompt,
  });
 
  return {
    prompt: result.prompt,
    pack: result.pack,
  };
}

