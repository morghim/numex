/**
 * Unified Prompt Builder Service
 * Orchestrates context pack + learned context with task classification and token cap.
 * Use this to get a single assembled prompt (context + learned) that respects context needs and stays under a token budget.
 */

import { contextPackService } from './context-pack.service.js';
import { buildPromptContext } from '../utils/prompt-context-builder.js';
import { classifyTask, type ContextNeeds } from './task-classification.service.js';
import { getProjectProfile } from './project-profile.service.js';
import { countTokens, truncateToTokens } from '../utils/token-budget.js';
import { logger } from '../utils/logger.js';
import type { Task } from '../database/repositories/task.repository.js';

export interface UnifiedPromptBuilderInput {
  workspacePath: string;
  taskId: string;
  task: Task;
  agentId: string;
  agentType?: string;
  agentName?: string;
  basePrompt: string;
  triggerCommand?: string;
  /** Override max prompt tokens (default from classification). */
  maxPromptTokens?: number;
}

export interface UnifiedPromptBuilderResult {
  prompt: string;
  promptTokens: number;
  contextNeeds: ContextNeeds;
  /** Project profile one-liner (for logging). */
  projectOneLiner?: string;
}

/**
 * Build a dynamic prompt: context pack + learned context, with sections and token budget driven by task classification.
 */
export async function buildUnifiedPrompt(input: UnifiedPromptBuilderInput): Promise<UnifiedPromptBuilderResult> {
  const contextNeeds = classifyTask(
    {
      title: input.task.title,
      description: input.task.description,
      filesToModify: input.task.filesToModify,
      filesToRead: input.task.filesToRead,
    },
    input.triggerCommand
  );

  const maxTokens = input.maxPromptTokens ?? contextNeeds.suggestedMaxPromptTokens ?? 6000;

  const [contextPackResult, learnedResult, projectProfile] = await Promise.all([
    contextPackService.buildContextPack({
      workspacePath: input.workspacePath,
      taskId: input.taskId,
      agentId: input.agentId,
      agentType: input.agentType,
      agentName: input.agentName,
      basePrompt: input.basePrompt,
    }),
    buildPromptContext({
      workspacePath: input.workspacePath,
      projectId: input.task.projectId ?? input.workspacePath,
      taskTitle: input.task.title ?? undefined,
      taskDescription: input.task.description ?? undefined,
      taskId: input.taskId,
      filePaths: [...(input.task.filesToModify ?? []), ...(input.task.filesToRead ?? [])].slice(0, contextNeeds.fileListMax),
      maxKBEntries: contextNeeds.includeKnowledge ? 3 : 0,
      maxContextTokens: 800,
      includeRules: contextNeeds.includeRules,
      includeSkills: contextNeeds.includeSkills,
      includeKnowledge: contextNeeds.includeKnowledge,
    }),
    getProjectProfile(input.workspacePath).catch(() => null),
  ]);

  let assembled = contextPackResult.prompt;
  if (learnedResult.contextBlock) {
    assembled = `${learnedResult.contextBlock}\n${assembled}`;
  }

  const currentTokens = countTokens(assembled);
  if (currentTokens > maxTokens) {
    assembled = truncateToTokens(assembled, maxTokens);
    logger.info(`📐 Unified prompt truncated to ${maxTokens} tokens (was ${currentTokens})`);
  }

  const promptTokens = countTokens(assembled);
  return {
    prompt: assembled,
    promptTokens,
    contextNeeds,
    projectOneLiner: projectProfile?.oneLiner,
  };
}
