/**
 * Backlog Processor CLI Commands
 * Commands to start and manage backlog processing. Start/run both start processBacklogWorkflow
 * (same workflow as POST /api/backlog/process). Options align with API body: projectId, owner,
 * maxItems, autoAssign, agentAutomationEnabled (via --agent-automation or BACKLOG_AGENT_AUTOMATION_ENABLED).
 */

import { Command } from 'commander';
import { createTemporalClient } from '../../temporal/client.js';
import { processBacklogWorkflow } from '../../temporal/workflows/backlog-processor.workflow.js';

export function registerBacklogProcessorCommands(program: Command) {
  const backlogProcessorCmd = program
    .command('backlog-processor')
    .description('Manage automatic backlog processing');

  // Start processing (start and run both trigger the same workflow)
  const startOptions = {
    projectId: 'PVT_kwHOBGK2Jc4BNZNC',
    owner: 'morghim',
    maxItems: '50',
    autoAssign: true,
    agentAutomation: false,
  };
  const runBacklogWorkflow = async (options: typeof startOptions) => {
    console.log('🚀 Starting backlog processor...\n');
    const client = await createTemporalClient();
    const agentAutomationEnabled = options.agentAutomation === true || process.env.BACKLOG_AGENT_AUTOMATION_ENABLED === 'true';
    const workflowId = `backlog-processor-${Date.now()}`;
    const handle = await client.workflow.start(processBacklogWorkflow, {
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
      workflowId,
      args: [{
        projectId: options.projectId,
        owner: options.owner,
        maxItems: parseInt(options.maxItems, 10),
        autoAssign: options.autoAssign !== false,
        agentAutomationEnabled,
      }],
    });
    console.log(`✅ Started workflow: ${workflowId}`);
    console.log(`   Run ID: ${handle.firstExecutionRunId}`);
    console.log(`\n📊 Monitor at: http://localhost:8080/workflows/${workflowId}`);
    const result = await handle.result();
    console.log('\n✅ Processing complete!');
    console.log(`   Processed: ${result.processed}`);
    console.log(`   Completed: ${result.completed}`);
    console.log(`   Failed: ${result.failed}`);
    await client.connection.close();
  };

  backlogProcessorCmd
    .command('start')
    .description('Start processing backlog items')
    .option('--project-id <id>', 'GitHub Project ID', 'PVT_kwHOBGK2Jc4BNZNC')
    .option('--owner <owner>', 'GitHub owner', 'morghim')
    .option('--max-items <number>', 'Maximum items to process', '50')
    .option('--auto-assign', 'Auto-assign to agents', true)
    .option('--agent-automation', 'Enable agent automation (prepare task + start agent workflow per item)', false)
    .action(async (options) => {
      try {
        await runBacklogWorkflow(options);
      } catch (error: any) {
        console.error('❌ Failed to start backlog processor:', error.message);
        process.exit(1);
      }
    });

  backlogProcessorCmd
    .command('run')
    .description('Run backlog processing once (same as start; triggers processBacklogWorkflow)')
    .option('--project-id <id>', 'GitHub Project ID', startOptions.projectId)
    .option('--owner <owner>', 'GitHub owner', startOptions.owner)
    .option('--max-items <number>', 'Maximum items to process', startOptions.maxItems)
    .option('--auto-assign', 'Auto-assign to agents', startOptions.autoAssign)
    .option('--agent-automation', 'Enable agent automation (prepare task + start agent workflow per item)', startOptions.agentAutomation)
    .action(async (options) => {
      try {
        await runBacklogWorkflow(options);
      } catch (error: any) {
        console.error('❌ Failed to run backlog processor:', error.message);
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

        console.log(`\n📊 Workflow Status: ${workflowId}`);
        console.log(`   Status: ${description.status.name}`);
        console.log(`   Run ID: ${description.runId}`);

        if (description.status.name === 'COMPLETED') {
          const result = await handle.result();
          console.log(`\n✅ Result:`);
          console.log(`   Processed: ${result.processed}`);
          console.log(`   Completed: ${result.completed}`);
          console.log(`   Failed: ${result.failed}`);
        }

        await client.connection.close();
      } catch (error: any) {
        console.error('❌ Failed to get status:', error.message);
        process.exit(1);
      }
    });
}
