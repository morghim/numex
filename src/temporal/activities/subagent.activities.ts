/**
 * Subagent Activities
 * Activities for subagent creation and execution
 */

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
    console.log(`✅ Created ${subagentConfigs.length} subagent config(s) for task ${task.id}`);
  } else {
    console.log(`ℹ️  Task ${task.id} does not require subagents (complexity threshold: ${complexityThreshold})`);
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
  const { workspacePath, task, basePrompt, subagentConfigs } = input;

  // Build prompt with subagent instructions
  const enhancedPrompt = subagentService.buildPromptWithSubagents(
    basePrompt,
    subagentConfigs
  );

  // Execute main agent with subagent support
  const mainOutput = await cursorAgentService.spawnAgentAndCollectResponse(
    enhancedPrompt,
    workspacePath,
    {
      taskId: task.id,
      subagentConfigs,
      timeout: 10 * 60 * 1000, // 10 minutes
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

  console.log(`✅ Subagent execution completed for task ${task.id}`);
  console.log(`   Main output length: ${mainOutputText.length}`);
  console.log(`   Subagent results: ${subagentResults.length}`);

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

  console.log(`✅ Collected ${validResults.length} valid subagent result(s) for task ${taskId}`);

  return validResults;
}
