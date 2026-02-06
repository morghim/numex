#!/usr/bin/env node
/**
 * Auto Backlog Processor
 * Automatically starts processing backlog items and keeps running
 * This script should run as a service/daemon
 */

import { processBacklogWorkflow, continuousBacklogProcessor } from '../src/temporal/workflows/backlog-processor.workflow.js';
import { createTemporalClient } from '../src/temporal/client.js';

const PROJECT_ID = process.env.GITHUB_PROJECT_ID || 'PVT_kwHOBGK2Jc4BNZNC'; // Project #2
const OWNER = process.env.GITHUB_OWNER || 'morghim';
const INTERVAL_MINUTES = parseInt(process.env.BACKLOG_PROCESS_INTERVAL || '60', 10);

async function startAutoProcessor() {
  console.log('🚀 Starting Auto Backlog Processor');
  console.log(`   Project ID: ${PROJECT_ID}`);
  console.log(`   Owner: ${OWNER}`);
  console.log(`   Interval: ${INTERVAL_MINUTES} minutes`);
  console.log('');

  while (true) {
    try {
      console.log(`\n⏰ [${new Date().toISOString()}] Starting backlog processing cycle...`);

      // Connect to Temporal
      const client = await createTemporalClient();

      // Start the backlog processor workflow
      const workflowId = `backlog-processor-${Date.now()}`;
      
      const agentAutomationEnabled = process.env.BACKLOG_AGENT_AUTOMATION_ENABLED === 'true';
      const handle = await client.workflow.start(processBacklogWorkflow, {
        taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
        workflowId,
        args: [{
          projectId: PROJECT_ID,
          owner: OWNER,
          maxItems: 50,
          autoAssign: true,
          agentAutomationEnabled,
        }],
      });

      console.log(`✅ Started workflow: ${workflowId}`);

      // Wait for result (with timeout)
      const result = await Promise.race([
        handle.result(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Workflow timeout')), 30 * 60 * 1000) // 30 min timeout
        ),
      ]) as any;
      
      console.log(`✅ Cycle complete:`);
      console.log(`   Processed: ${result.processed}`);
      console.log(`   Completed: ${result.completed}`);
      console.log(`   Failed: ${result.failed}`);

      await client.connection.close();

      // Wait before next cycle
      console.log(`\n⏳ Waiting ${INTERVAL_MINUTES} minutes before next cycle...`);
      await new Promise(resolve => setTimeout(resolve, INTERVAL_MINUTES * 60 * 1000));

    } catch (error: any) {
      console.error(`❌ Error in backlog processing cycle:`, error.message);
      console.error(`   Retrying in 5 minutes...`);
      
      // Wait 5 minutes before retrying on error
      await new Promise(resolve => setTimeout(resolve, 5 * 60 * 1000));
    }
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down auto backlog processor...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down auto backlog processor...');
  process.exit(0);
});

// Start the processor
startAutoProcessor().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
