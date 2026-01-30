/**
 * Workflow CLI Commands
 */

import { Command } from 'commander';
import { formatSuccess, formatError, formatInfo, formatSection, formatTable } from '../utils/output.js';
import { createTemporalClient } from '../../temporal/client.js';
import { taskSchedulerWorkflow, scheduledTaskSchedulerWorkflow } from '../../temporal/workflows/task-scheduler.workflow.js';
import { getTemporalConfig } from '../../config/temporal.config.js';
import { selectProject } from '../utils/prompts.js';
import { logger } from '../../utils/logger.js';

export function registerWorkflowCommands(program: Command) {
  const workflowCmd = program
    .command('workflow')
    .description('Manage Temporal workflows')
    .alias('wf');

  // List workflows
  workflowCmd
    .command('list')
    .description('List workflows')
    .alias('ls')
    .option('--status <status>', 'Filter by status')
    .action(async (options) => {
      try {
        const client = await createTemporalClient();
        // Note: Temporal client doesn't have a direct list method
        // This would require using the gRPC API or Temporal UI
        formatInfo('Workflow listing');
        formatInfo('View workflows at: http://localhost:8080');
        formatInfo('Or use Temporal CLI: tctl workflow list');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Workflow status
  workflowCmd
    .command('status')
    .description('Show workflow status')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();
        const handle = client.workflow.getHandle(workflowId);
        const description = await handle.describe();

        formatSection('Workflow Status');
        logger.info(`ID: ${description.workflowId}`);
        logger.info(`Type: ${(description as any).workflowType?.name || (description as any).workflowType || 'Unknown'}`);
        logger.info(`Status: ${description.status?.name || description.status || 'Unknown'}`);
        logger.info(`Start Time: ${description.startTime || 'Unknown'}`);
        if (description.closeTime) {
          logger.info(`Close Time: ${description.closeTime}`);
        }
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Cancel workflow
  workflowCmd
    .command('cancel')
    .description('Cancel a workflow')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();
        const handle = client.workflow.getHandle(workflowId);
        await handle.cancel();

        formatSuccess(`Workflow ${workflowId} cancelled`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Retry workflow
  workflowCmd
    .command('retry')
    .description('Retry a failed workflow')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        formatInfo('Workflow retry');
        formatInfo('Use Temporal UI or CLI to retry workflows');
        formatInfo('Temporal UI: http://localhost:8080');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Start task scheduler (pull-based scheduling)
  workflowCmd
    .command('scheduler:start')
    .description('Start pull-based task scheduler workflow')
    .alias('schedule:start')
    .option('--workspace <path>', 'Workspace path')
    .option('--poll-interval <seconds>', 'Poll interval in seconds', '30')
    .option('--max-concurrent <number>', 'Max concurrent tasks', '5')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const pollInterval = parseInt(options.pollInterval || '30', 10);
        const maxConcurrent = parseInt(options.maxConcurrent || '5', 10);

        formatSection('Starting Task Scheduler');
        formatInfo(`Workspace: ${workspacePath}`);
        formatInfo(`Poll Interval: ${pollInterval}s`);
        formatInfo(`Max Concurrent: ${maxConcurrent}`);

        const client = await createTemporalClient();
        const config = getTemporalConfig();

        const workflowId = `task-scheduler-${Date.now()}`;
        const handle = await client.workflow.start(taskSchedulerWorkflow, {
          taskQueue: config.taskQueue,
          workflowId,
          args: [
            {
              workspacePath,
              pollIntervalSeconds: pollInterval,
              maxConcurrentTasks: maxConcurrent,
              enabled: true,
            },
          ],
        });

        formatSuccess('✅ Task Scheduler started!');
        logger.info(`   Workflow ID: ${handle.workflowId}`);
        logger.info(`   Workspace: ${workspacePath}`);
        logger.info(`\n📊 Monitor:`);
        logger.info(`   Temporal UI: http://localhost:8080`);
        logger.info(`   CLI: npm run cli workflow status ${handle.workflowId}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Stop task scheduler
  workflowCmd
    .command('scheduler:stop')
    .description('Stop task scheduler workflow')
    .alias('schedule:stop')
    .argument('[workflow-id]', 'Scheduler workflow ID (optional, will find if not provided)')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();

        if (!workflowId) {
          formatInfo('Finding scheduler workflow...');
          // In production, you might want to query for running scheduler workflows
          formatInfo('Please provide workflow ID or use Temporal UI to find and cancel it');
          formatInfo('Temporal UI: http://localhost:8080');
          return;
        }

        const handle = client.workflow.getHandle(workflowId);
        await handle.cancel();

        formatSuccess(`✅ Scheduler workflow ${workflowId} cancelled`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
