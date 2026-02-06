/**
 * Scheduler Activities
 * Activities for task scheduling and workflow management. Reused by multiple workflows
 * (no duplicate agent-start logic):
 * - task-scheduler.workflow.ts: polls READY tasks and starts agent coordination per task
 * - backlog-processor.workflow.ts: when agentAutomationEnabled, prepares task then starts
 *   agent coordination via this same activity (same path as task scheduler).
 *
 * Exports: startAgentCoordinationWorkflowActivity, getRunningWorkflowsActivity.
 */

import { createTemporalClient } from '../client.js';
import { getTemporalConfig, getTemporalTimeoutConfig } from '../../config/temporal.config.js';
import { agentCoordinationWorkflow } from '../workflows/agent-coordination.workflow.js';

export interface StartWorkflowInput {
  workspacePath: string;
  taskId: string;
}

/**
 * Start agent coordination workflow for a task. Single implementation reused by
 * task-scheduler workflow and backlog-processor workflow (prepare → this activity).
 */
export async function startAgentCoordinationWorkflowActivity(
  input: StartWorkflowInput
): Promise<string> {
  console.log('🚀 [Activity] Starting agent coordination workflow');
  console.log(`   Task ID: ${input.taskId}`);
  console.log(`   Workspace: ${input.workspacePath}`);

  try {
    const client = await createTemporalClient();
    const config = getTemporalConfig();
    const timeouts = getTemporalTimeoutConfig();

    // Sanitize workflow ID
    const sanitizedTaskId = input.taskId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const workflowId = `task-${sanitizedTaskId}-${Date.now()}`;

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
          subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
          enableSubagents: process.env.ENABLE_SUBAGENTS !== 'false',
        },
      ],
    });

    console.log('✅ [Activity] Workflow started successfully');
    console.log(`   Workflow ID: ${handle.workflowId}`);
    console.log(`   Task ID: ${input.taskId}`);

    return handle.workflowId;
  } catch (error: any) {
    console.error('❌ [Activity] Failed to start workflow');
    console.error(`   Task ID: ${input.taskId}`);
    console.error(`   Error: ${error.message}`);
    throw new Error(`Failed to start workflow: ${error.message}`);
  }
}

/**
 * Get running workflows for a workspace
 * Returns workflow IDs that are currently running
 */
export async function getRunningWorkflowsActivity(
  workspacePath: string
): Promise<string[]> {
  console.log('🔍 [Activity] Getting running workflows');
  console.log(`   Workspace: ${workspacePath}`);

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
    console.log('ℹ️  [Activity] Workflow listing - using placeholder');
    console.log(`   Note: Implement proper workflow listing in production`);

    return workflowIds;
  } catch (error: any) {
    console.error('❌ [Activity] Failed to get running workflows');
    console.error(`   Error: ${error.message}`);
    // Return empty array on error to allow scheduling to continue
    return [];
  }
}
