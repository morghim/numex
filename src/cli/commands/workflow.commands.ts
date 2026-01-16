/**
 * Workflow CLI Commands
 */

import { Command } from 'commander';
import { formatSuccess, formatError, formatInfo, formatSection, formatTable } from '../utils/output';
import { createTemporalClient } from '../../temporal/client';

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
        console.log(`ID: ${description.workflowId}`);
        console.log(`Type: ${(description as any).workflowType?.name || (description as any).workflowType || 'Unknown'}`);
        console.log(`Status: ${description.status?.name || description.status || 'Unknown'}`);
        console.log(`Start Time: ${description.startTime || 'Unknown'}`);
        if (description.closeTime) {
          console.log(`Close Time: ${description.closeTime}`);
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
}
