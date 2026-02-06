/**
 * Backlog Processor Workflow
 * Automatically processes backlog items from GitHub Projects
 */

import { logger } from '../../utils/logger.js';
import { proxyActivities, sleep } from '@temporalio/workflow';
import type * as activities from '../activities/backlog-processor.activities.js';

const { processBacklogItem, syncBacklogFromGitHub, updateIssueStatus } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '1s',
    backoffCoefficient: 2,
    maximumAttempts: 3,
  },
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
}

/**
 * Main workflow to process backlog items
 */
export async function processBacklogWorkflow(input: BacklogProcessorInput): Promise<{
  processed: number;
  completed: number;
  failed: number;
}> {
  logger.info(`🚀 Starting backlog processor for project ${input.projectId}`);

  // Step 1: Sync backlog from GitHub
  const backlogItems = await syncBacklogFromGitHub({
    projectId: input.projectId,
    owner: input.owner,
    maxItems: input.maxItems || 50,
  });

  logger.info(`📋 Found ${backlogItems.length} backlog items`);

  let processed = 0;
  let completed = 0;
  let failed = 0;

  // Step 2: Process each backlog item
  for (const item of backlogItems) {
    try {
      logger.info(`📌 Processing: ${item.title} (#${item.issueNumber})`);

      // Move issue to "In Progress"
      await updateIssueStatus({
        repo: item.repository,
        issueNumber: item.issueNumber,
        status: 'in_progress',
      });

      // Process the backlog item
      const result = await processBacklogItem({
        item,
        autoAssign: input.autoAssign || false,
      });

      if (result.success) {
        logger.info(`✅ Completed: ${item.title}`);
        completed++;

        // Move issue to "Done"
        await updateIssueStatus({
          repo: item.repository,
          issueNumber: item.issueNumber,
          status: 'done',
        });
      } else {
        logger.info(`⚠️  Failed: ${item.title} - ${result.error}`);
        failed++;

        // Move issue back to "Backlog" or "Blocked"
        await updateIssueStatus({
          repo: item.repository,
          issueNumber: item.issueNumber,
          status: result.error?.includes('blocked') ? 'blocked' : 'backlog',
        });
      }

      processed++;

      // Small delay between items
      await sleep('2s');
    } catch (error: any) {
      logger.error(`❌ Error processing ${item.title}:`, error.message);
      failed++;
      processed++;
    }
  }

  logger.info(`✅ Backlog processing complete: ${processed} processed, ${completed} completed, ${failed} failed`);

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
      logger.error('Error in continuous backlog processor:', error.message);
    }

    // Wait before next iteration
    await sleep(interval);
  }
}
