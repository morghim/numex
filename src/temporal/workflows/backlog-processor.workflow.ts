/**
 * Backlog Processor Workflow
 * Automatically processes backlog items from GitHub Projects. Activities live in
 * backlog-processor.activities.ts (syncBacklogFromGitHub, prepareTaskForBacklogItemActivity,
 * processBacklogItem, updateIssueStatus); this workflow orchestrates them.
 *
 * When agentAutomationEnabled is true: for each item the workflow calls prepareTaskForBacklogItem
 * then startAgentCoordinationWorkflowActivity (same path as task scheduler). Activities do not
 * call other activities; the workflow orchestrates both.
 */

import { proxyActivities, sleep } from '@temporalio/workflow';
import type * as backlogActivities from '../activities/backlog-processor.activities.js';
import type * as schedulerActivities from '../activities/scheduler.activities.js';

const {
  processBacklogItem,
  syncBacklogFromGitHub,
  updateIssueStatus,
  prepareTaskForBacklogItemActivity,
} = proxyActivities<typeof backlogActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '1s',
    backoffCoefficient: 2,
    maximumAttempts: 3,
  },
});

const { startAgentCoordinationWorkflowActivity } = proxyActivities<typeof schedulerActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 2 },
});

export interface BacklogItem {
  id: string;
  issueNumber: number;
  title: string;
  body: string;
  repository: string;
  status: string;
}

export interface BacklogProcessorInput {
  projectId: string;
  owner: string;
  maxItems?: number;
  autoAssign?: boolean;
  /** When true, each backlog item gets a task prepared and agent coordination workflow started (same path as scheduler). */
  agentAutomationEnabled?: boolean;
}

/**
 * Main workflow to process backlog items
 */
export async function processBacklogWorkflow(input: BacklogProcessorInput): Promise<{
  processed: number;
  completed: number;
  failed: number;
}> {
  console.log(`🚀 Starting backlog processor for project ${input.projectId}`);

  // Step 1: Sync backlog from GitHub
  const backlogItems = await syncBacklogFromGitHub({
    projectId: input.projectId,
    owner: input.owner,
    maxItems: input.maxItems || 50,
  });

  console.log(`📋 Found ${backlogItems.length} backlog items`);

  let processed = 0;
  let completed = 0;
  let failed = 0;

  const agentAutomationEnabled = input.agentAutomationEnabled === true;

  // Step 2: Process each backlog item
  for (const item of backlogItems) {
    try {
      console.log(`📌 Processing: ${item.title} (#${item.issueNumber})`);

      // Move issue to "In Progress"
      await updateIssueStatus({
        repo: item.repository,
        issueNumber: item.issueNumber,
        status: 'in_progress',
      });

      if (agentAutomationEnabled) {
        // First workflow: backlog item → create/get task (prepare) → start existing agent coordination
        // workflow via startAgentCoordinationWorkflowActivity (same path as task scheduler). No new agent-spawning logic.
        try {
          const prepared = await prepareTaskForBacklogItemActivity({
            repository: item.repository,
            issueNumber: item.issueNumber,
            title: item.title,
            body: item.body,
          });
          await startAgentCoordinationWorkflowActivity({
            workspacePath: prepared.workspacePath,
            taskId: prepared.taskId,
          });
          completed++;
          console.log(`✅ Agent workflow started: ${item.title}`);
          await updateIssueStatus({
            repo: item.repository,
            issueNumber: item.issueNumber,
            status: 'in_progress',
          });
        } catch (err: any) {
          console.error(`❌ Agent automation failed for ${item.title}:`, err.message);
          failed++;
          await updateIssueStatus({
            repo: item.repository,
            issueNumber: item.issueNumber,
            status: 'backlog',
          });
        }
      } else {
        // Legacy: process via processBacklogItem activity
        const result = await processBacklogItem({
          item,
          autoAssign: input.autoAssign || false,
        });

        if (result.success) {
          console.log(`✅ Completed: ${item.title}`);
          completed++;
          await updateIssueStatus({
            repo: item.repository,
            issueNumber: item.issueNumber,
            status: 'done',
          });
        } else {
          console.log(`⚠️  Failed: ${item.title} - ${result.error}`);
          failed++;
          await updateIssueStatus({
            repo: item.repository,
            issueNumber: item.issueNumber,
            status: result.error?.includes('blocked') ? 'blocked' : 'backlog',
          });
        }
      }

      processed++;
      await sleep('2s');
    } catch (error: any) {
      console.error(`❌ Error processing ${item.title}:`, error.message);
      failed++;
      processed++;
    }
  }

  console.log(`✅ Backlog processing complete: ${processed} processed, ${completed} completed, ${failed} failed`);

  return {
    processed,
    completed,
    failed,
  };
}

/**
 * Continuous backlog processor (runs periodically)
 */
export async function continuousBacklogProcessor(input: BacklogProcessorInput & {
  intervalMinutes?: number;
}): Promise<void> {
  const interval = (input.intervalMinutes || 60) * 60 * 1000; // Convert to milliseconds

  while (true) {
    try {
      await processBacklogWorkflow(input);
    } catch (error: any) {
      console.error('Error in continuous backlog processor:', error.message);
    }

    // Wait before next iteration
    await sleep(interval);
  }
}
