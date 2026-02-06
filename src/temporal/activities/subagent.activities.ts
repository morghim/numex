/**
 * Subagent Activities
 * Activities for subagent creation and execution
 */

import { logger } from '../../utils/logger.js';
import { proxyActivities } from '@temporalio/workflow';
import { subagentService, SubagentConfig, SubagentResult } from '../../services/subagent.service.js';
import { Task } from '../../database/repositories/task.repository.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';

export interface CreateSubagentsInput {
  workspacePath: string;
  task: Task;
  complexityThreshold?: number;
}

export interface CreateSubagentsOutput {
  shouldUseSubagents: boolean;
  subagentConfigs: SubagentConfig[];
}

export interface ExecuteSubagentsInput {
  workspacePath: string;
  task: Task;
  basePrompt: string;
  subagentConfigs: SubagentConfig[];
  projectWorkspacePath?: string; // Project workspace path for database operations
}

export interface ExecuteSubagentsOutput {
  mainAgentOutput: string;
  subagentResults: SubagentResult[];
  mergedOutput: string;
}

/**
 * Create subagent configurations for a task
 */
export async function createSubagentsActivity(
  input: CreateSubagentsInput
): Promise<CreateSubagentsOutput> {
  const { workspacePath, task, complexityThreshold = 5 } = input;

  const shouldUse = subagentService.shouldUseSubagents(task, complexityThreshold);
  let subagentConfigs: SubagentConfig[] = [];

  if (shouldUse) {
    subagentConfigs = subagentService.createSubagentConfigs(task);
    try {
      const fileConfigs = await subagentService.loadFileBasedSubagentConfigs(workspacePath);
      if (fileConfigs.length > 0) {
        subagentConfigs = subagentService.mergeSubagentConfigs(subagentConfigs, fileConfigs);
        logger.info(`✅ Merged ${fileConfigs.length} file-based subagent(s) from .cursur/agents/`);
      }
    } catch (err) {
      logger.warn('⚠️  Failed to load file-based subagents from .cursur/agents/, using task-derived only:', err);
    }
    logger.info(`✅ Created ${subagentConfigs.length} subagent config(s) for task ${task.id}`);
  } else {
    logger.info(`ℹ️  Task ${task.id} does not require subagents (complexity threshold: ${complexityThreshold})`);
  }

  return {
    shouldUseSubagents: shouldUse,
    subagentConfigs,
  };
}

/**
 * Execute subagents in parallel with main agent
 */
export async function executeSubagentsActivity(
  input: ExecuteSubagentsInput
): Promise<ExecuteSubagentsOutput> {
  const { workspacePath, task, basePrompt, subagentConfigs, projectWorkspacePath } = input;

  logger.info(`📊 [Subagent Activity] Workspace paths for task ${task.id}`);
  logger.info(`   Agent workspace: ${workspacePath}`);
  logger.info(`   Project workspace: ${projectWorkspacePath || 'not provided (using agent workspace)'}`);

  // Build prompt with subagent instructions (include workspace path)
  const enhancedPrompt = subagentService.buildPromptWithSubagents(
    basePrompt,
    subagentConfigs,
    workspacePath
  );

  // Execute main agent with subagent support
  const mainOutput = await cursorAgentService.spawnAgentAndCollectResponse(
    enhancedPrompt,
    workspacePath,
    {
      taskId: task.id,
      subagentConfigs,
      timeout: 10 * 60 * 1000, // 10 minutes
      projectWorkspacePath: projectWorkspacePath, // Pass project workspace for database operations
    }
  );

  const mainOutputText = typeof mainOutput === 'string' ? mainOutput : mainOutput.text;

  // Parse subagent results from output
  const subagentResults = subagentService.parseSubagentResults(mainOutputText);

  // Merge results
  const mergedOutput = subagentService.mergeSubagentResults(
    mainOutputText,
    subagentResults
  );

  logger.info(`✅ Subagent execution completed for task ${task.id}`);
  logger.info(`   Main output length: ${mainOutputText.length}`);
  logger.info(`   Subagent results: ${subagentResults.length}`);

  return {
    mainAgentOutput: mainOutputText,
    subagentResults,
    mergedOutput,
  };
}

/**
 * Collect and aggregate subagent results
 */
export async function collectSubagentResultsActivity(
  workspacePath: string,
  taskId: string,
  subagentResults: SubagentResult[]
): Promise<SubagentResult[]> {
  // Validate and filter successful results
  const validResults = subagentResults.filter(
    (result) => result.success && result.output.trim().length > 0
  );

  logger.info(`✅ Collected ${validResults.length} valid subagent result(s) for task ${taskId}`);

  return validResults;
}
