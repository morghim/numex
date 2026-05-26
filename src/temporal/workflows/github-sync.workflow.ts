/**
 * GitHub Sync Workflow
 * Orchestrates synchronization between GitHub Projects and local database
 */

import { proxyActivities, log, sleep } from '@temporalio/workflow';
import type * as activities from '../activities/github.activities.js';
import { workflowOptions } from './workflow-options.js';

const {
  syncFromGitHubActivity,
  getSyncStateActivity,
} = proxyActivities<typeof activities>({
  ...workflowOptions.medium5mRetry3Backoff,
});

export interface GitHubSyncInput {
  workspacePath: string;
  interval?: number; // Sync interval in seconds
}

/**
 * GitHub sync workflow
 * Periodically syncs from GitHub Projects
 */
export async function githubSyncWorkflow(
  input: GitHubSyncInput
): Promise<void> {
  const interval = input.interval || 300; // Default 5 minutes

  log.info('Starting GitHub sync workflow', { workspacePath: input.workspacePath, interval });

  while (true) {
    try {
      log.info('Syncing from GitHub', { workspacePath: input.workspacePath });

      const result = await syncFromGitHubActivity(input.workspacePath) as { itemsProcessed: number; itemsCreated: number; itemsUpdated: number; errors: unknown[] };

      log.info('Sync completed', {
        itemsProcessed: result.itemsProcessed,
        itemsCreated: result.itemsCreated,
        itemsUpdated: result.itemsUpdated,
        errors: result.errors.length,
      });

      if (result.errors.length > 0) {
        log.warn('Sync completed with errors', { errors: result.errors });
      }

      // Wait for next sync interval
      await sleep(interval * 1000);
    } catch (error: any) {
      log.error('Sync failed', { error: error.message });
      // Wait a bit before retrying
      await sleep(60 * 1000); // 1 minute
    }
  }
}

/**
 * One-time sync workflow
 */
export async function githubSyncOnceWorkflow(
  workspacePath: string
): Promise<any> {
  log.info('Starting one-time GitHub sync', { workspacePath });

  try {
    const result = await syncFromGitHubActivity(workspacePath) as { itemsProcessed: number; itemsCreated: number; itemsUpdated: number; errors?: unknown[] };
    
    log.info('One-time sync completed', {
      itemsProcessed: result.itemsProcessed,
      itemsCreated: result.itemsCreated,
      itemsUpdated: result.itemsUpdated,
    });

    return result;
  } catch (error: any) {
    log.error('One-time sync failed', { error: error.message });
    throw error;
  }
}
