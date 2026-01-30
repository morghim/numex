/**
 * Backlog Processor CLI Commands
 * Commands to start and manage backlog processing
 */

import { Command } from 'commander';
import { createTemporalClient } from '../../temporal/client.js';
import { processBacklogWorkflow } from '../../temporal/workflows/backlog-processor.workflow.js';
import { logger } from '../../utils/logger.js';

export function registerBacklogProcessorCommands(program: Command) {
  const backlogProcessorCmd = program
    .command('backlog-processor')
    .description('Manage automatic backlog processing');

  // Start processing
  backlogProcessorCmd
    .command('start')
    .description('Start processing backlog items')
    .option('--project-id <id>', 'GitHub Project ID', 'PVT_kwHOBGK2Jc4BNZNC')
    .option('--owner <owner>', 'GitHub owner', 'morghim')
    .option('--max-items <number>', 'Maximum items to process', '50')
    .option('--auto-assign', 'Auto-assign to agents', true)
    .action(async (options) => {
      try {
        logger.info('🚀 Starting backlog processor...\n');

        const client = await createTemporalClient();

        const workflowId = `backlog-processor-${Date.now()}`;
        const handle = await client.workflow.start(processBacklogWorkflow, {
          taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
          workflowId,
          args: [{
            projectId: options.projectId,
            owner: options.owner,
            maxItems: parseInt(options.maxItems, 10),
            autoAssign: options.autoAssign !== false,
          }],
        });

        logger.info(`✅ Started workflow: ${workflowId}`);
        logger.info(`   Run ID: ${handle.firstExecutionRunId}`);
        logger.info(`\n📊 Monitor at: http://localhost:8080/workflows/${workflowId}`);

        // Wait for result
        const result = await handle.result();

        logger.info('\n✅ Processing complete!');
        logger.info(`   Processed: ${result.processed}`);
        logger.info(`   Completed: ${result.completed}`);
        logger.info(`   Failed: ${result.failed}`);

        await client.connection.close();
      } catch (error: any) {
        logger.error('❌ Failed to start backlog processor:', error.message);
        process.exit(1);
      }
    });

  // Status
  backlogProcessorCmd
    .command('status')
    .description('Get backlog processing status')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();

        const handle = client.workflow.getHandle(workflowId);
        const description = await handle.describe();

        logger.info(`\n📊 Workflow Status: ${workflowId}`);
        logger.info(`   Status: ${description.status.name}`);
        logger.info(`   Run ID: ${description.runId}`);

        if (description.status.name === 'COMPLETED') {
          const result = await handle.result();
          logger.info(`\n✅ Result:`);
          logger.info(`   Processed: ${result.processed}`);
          logger.info(`   Completed: ${result.completed}`);
          logger.info(`   Failed: ${result.failed}`);
        }

        await client.connection.close();
      } catch (error: any) {
        logger.error('❌ Failed to get status:', error.message);
        process.exit(1);
      }
    });
}
