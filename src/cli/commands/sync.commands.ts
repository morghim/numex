/**
 * Sync CLI Commands
 */

import { Command } from 'commander';
import { syncService } from '../../services/sync.service.js';
import { formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { createTemporalClient } from '../../temporal/client.js';
import { githubSyncOnceWorkflow } from '../../temporal/workflows/github-sync.workflow.js';

export function registerSyncCommands(program: Command) {
  const syncCmd = program
    .command('sync')
    .description('GitHub synchronization')
    .alias('s');

  // Sync status
  syncCmd
    .command('status')
    .description('Show sync status')
    .option('--workspace <path>', 'Workspace path')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const state = await syncService.getSyncState(workspacePath);
        if (!state) {
          formatError('Sync state not found');
          process.exit(1);
        }

        formatSection('Sync Status');
        console.log(`Status: ${state.syncStatus}`);
        console.log(`Last Sync: ${state.lastSyncAt ? state.lastSyncAt.toISOString() : 'Never'}`);
        console.log(`Last GitHub Item ID: ${state.lastGitHubItemId || '-'}`);
        if (state.errorMessage) {
          console.log(`Error: ${state.errorMessage}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Sync now
  syncCmd
    .command('now')
    .description('Sync from GitHub now')
    .option('--workspace <path>', 'Workspace path')
    .option('--temporal', 'Use Temporal workflow')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (options.temporal) {
          formatInfo('Starting sync via Temporal workflow...');
          const client = await createTemporalClient();
          const handle = await client.workflow.start(githubSyncOnceWorkflow, {
            taskQueue: 'opencode-tasks',
            workflowId: `sync-${Date.now()}`,
            args: [workspacePath],
          });

          formatSuccess(`Sync workflow started: ${handle.workflowId}`);
          formatInfo(`Monitor at: http://localhost:8080`);
        } else {
          formatInfo('Syncing from GitHub...');
          const result = await syncService.syncFromGitHub(workspacePath);

          formatSection('Sync Results');
          console.log(`Items Processed: ${result.itemsProcessed}`);
          console.log(`Items Created: ${result.itemsCreated}`);
          console.log(`Items Updated: ${result.itemsUpdated}`);

          if (result.errors.length > 0) {
            formatError(`Errors: ${result.errors.length}`);
            result.errors.forEach((err) => console.error(`  - ${err}`));
          } else {
            formatSuccess('Sync completed successfully');
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Setup sync
  syncCmd
    .command('setup')
    .description('Setup GitHub Project sync')
    .argument('[project-name]', 'Project name')
    .option('--workspace <path>', 'Workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .action(async (projectName, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatInfo('Sync setup');
        formatInfo('GitHub Project sync is configured during project initialization.');
        formatInfo('To update GitHub Project ID, edit the project database.');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
