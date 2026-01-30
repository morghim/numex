/**
 * Subagent Workflow
 * Orchestrates main agent + subagents for complex tasks
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type { Task } from '../../database/repositories/task.repository.js';
import type * as subagentActivities from '../activities/subagent.activities.js';
import type * as agentActivities from '../activities/agent.activities.js';

const {
  createSubagentsActivity,
  executeSubagentsActivity,
  collectSubagentResultsActivity,
} = proxyActivities<typeof subagentActivities>({
  startToCloseTimeout: '15 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getAgentResponseActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

export interface SubagentOrchestrationInput {
  workspacePath: string;
  task: Task;
  basePrompt: string;
  complexityThreshold?: number;
  projectWorkspacePath?: string; // Project workspace path for database operations
}

export interface SubagentOrchestrationOutput {
  success: boolean;
  mainAgentOutput: string;
  subagentResults: Array<{
    subagentName: string;
    output: string;
    success: boolean;
    error?: string;
  }>;
  mergedOutput: string;
  error?: string;
}

/**
 * Orchestrate main agent + subagents for complex tasks
 */
export async function subagentOrchestrationWorkflow(
  input: SubagentOrchestrationInput
): Promise<SubagentOrchestrationOutput> {
  log.info('Starting subagent orchestration workflow', {
    taskId: input.task.id,
    workspacePath: input.workspacePath,
    projectWorkspacePath: input.projectWorkspacePath || 'not provided (using agent workspace)',
  });

  try {
    // Step 1: Create subagent configurations
    log.info('Step 1: Creating subagent configurations', { taskId: input.task.id });
    const subagentConfig = await createSubagentsActivity({
      workspacePath: input.workspacePath,
      task: input.task,
      complexityThreshold: input.complexityThreshold || 5,
    });

    if (!subagentConfig.shouldUseSubagents || subagentConfig.subagentConfigs.length === 0) {
      log.info('Task does not require subagents, executing main agent only', {
        taskId: input.task.id,
      });

      // Execute main agent without subagents
      const mainOutputResult = await getAgentResponseActivity(
        input.basePrompt,
        input.workspacePath,
        {
          taskId: input.task.id,
          timeout: 10 * 60 * 1000,
          projectWorkspacePath: input.projectWorkspacePath, // Pass project workspace for database operations
        }
      );
      const mainOutput = typeof mainOutputResult === 'string' ? mainOutputResult : mainOutputResult.text;

      return {
        success: true,
        mainAgentOutput: mainOutput || '',
        subagentResults: [],
        mergedOutput: mainOutput || '',
      };
    }

    log.info('Subagents will be used', {
      taskId: input.task.id,
      subagentCount: subagentConfig.subagentConfigs.length,
      subagentNames: subagentConfig.subagentConfigs.map((c) => c.name),
    });

    // Step 2: Execute main agent with subagents
    log.info('Step 2: Executing main agent with subagents', { taskId: input.task.id });
    const executionResult = await executeSubagentsActivity({
      workspacePath: input.workspacePath,
      task: input.task,
      basePrompt: input.basePrompt,
      subagentConfigs: subagentConfig.subagentConfigs,
      projectWorkspacePath: input.projectWorkspacePath, // Pass project workspace for database operations
    });

    // Step 3: Collect and validate subagent results
    log.info('Step 3: Collecting subagent results', {
      taskId: input.task.id,
      resultCount: executionResult.subagentResults.length,
    });
    const validResults = await collectSubagentResultsActivity(
      input.workspacePath,
      input.task.id,
      executionResult.subagentResults
    );

    log.info('Subagent orchestration completed successfully', {
      taskId: input.task.id,
      mainOutputLength: executionResult.mainAgentOutput.length,
      validSubagentResults: validResults.length,
    });

    return {
      success: true,
      mainAgentOutput: executionResult.mainAgentOutput,
      subagentResults: validResults,
      mergedOutput: executionResult.mergedOutput,
    };
  } catch (error: any) {
    log.error('Subagent orchestration failed', {
      taskId: input.task.id,
      error: error.message,
      stack: error.stack,
    });

    return {
      success: false,
      mainAgentOutput: '',
      subagentResults: [],
      mergedOutput: '',
      error: error.message || String(error),
    };
  }
}
