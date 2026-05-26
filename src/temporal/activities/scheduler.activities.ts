/**
 * Scheduler Activities
 * Activities for task scheduling and workflow management
 */

import { logger } from '../../utils/logger.js';
import { createTemporalClient } from '../client.js';
import { getTemporalConfig, getTemporalTimeoutConfig } from '../../config/temporal.config.js';
import { config as appConfig } from '../../config/index.js';
import { getWorkspaceAutomationConfig } from '../../webhook/automation/workspace-config.js';
import { agentCoordinationWorkflow } from '../workflows/agent-coordination.workflow.js';

export interface StartWorkflowInput {
  workspacePath: string;
  taskId: string;
}

/**
 * Start agent coordination workflow for a task
 */
export async function startAgentCoordinationWorkflowActivity(
  input: StartWorkflowInput
): Promise<string> {
  logger.info('🚀 [Activity] Starting agent coordination workflow');
  logger.info(`   Task ID: ${input.taskId}`);
  logger.info(`   Workspace: ${input.workspacePath}`);

  try {
    const client = await createTemporalClient();
    const config = getTemporalConfig();
    const timeouts = getTemporalTimeoutConfig();

    // Sanitize workflow ID
    const sanitizedTaskId = input.taskId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const workflowId = `task-${sanitizedTaskId}-${Date.now()}`;

    const workspaceAutomation = await getWorkspaceAutomationConfig(input.workspacePath);
    const verifyViaAgent = workspaceAutomation.verifyViaAgent === true || appConfig.verifyViaAgent === true;

    const handle = await client.workflow.start(agentCoordinationWorkflow, {
      taskQueue: config.taskQueue,
      workflowId,
      args: [
        {
          workspacePath: input.workspacePath,
          taskId: input.taskId,
          // Keep workflow input type-safe; workflow will generate/fallback prompt if empty.
          prompt: '',
          agentActivityTimeoutMs: timeouts.agentActivityTimeoutMs,
          agentProcessTimeoutMs: timeouts.agentProcessTimeoutMs,
          buildTimeoutMs: timeouts.verifyBuildTimeoutMs,
          lintTimeoutMs: timeouts.verifyLintTimeoutMs,
          subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
          enableSubagents: process.env.ENABLE_SUBAGENTS !== 'false',
          verifyViaAgent,
        },
      ],
    });

    logger.info('✅ [Activity] Workflow started successfully');
    logger.info(`   Workflow ID: ${handle.workflowId}`);
    logger.info(`   Task ID: ${input.taskId}`);

    return handle.workflowId;
  } catch (error: unknown) {
    logger.error('❌ [Activity] Failed to start workflow');
    logger.error(`   Task ID: ${input.taskId}`);
    logger.error(`   Error: ${(error as Error).message}`);
    throw new Error(`Failed to start workflow: ${(error as Error).message}`);
  }
}

/**
 * Get running workflows for a workspace
 * Returns workflow IDs that are currently running
 */
export async function getRunningWorkflowsActivity(
  workspacePath: string
): Promise<string[]> {
  logger.info('🔍 [Activity] Getting running workflows');
  logger.info(`   Workspace: ${workspacePath}`);

  try {
    const client = await createTemporalClient();
    const config = getTemporalConfig();

    // List workflows with status RUNNING
    // Note: This is a simplified version. In production, you might want to:
    // 1. Use workflow queries to get running workflows
    // 2. Store workflow IDs in a database
    // 3. Use workflow signals to track status

    // For now, we'll use a pattern-based approach
    // In production, consider using Temporal's ListWorkflowExecutions API
    const workflowIds: string[] = [];

    // This is a placeholder - in production, implement proper workflow listing
    // You can use: client.workflow.list() or Temporal's gRPC API
    logger.info('ℹ️  [Activity] Workflow listing - using placeholder');
    logger.info(`   Note: Implement proper workflow listing in production`);

    return workflowIds;
  } catch (error: unknown) {
    logger.error('❌ [Activity] Failed to get running workflows');
    logger.error(`   Error: ${(error as Error).message}`);
    // Return empty array on error to allow scheduling to continue
    return [];
  }
}
