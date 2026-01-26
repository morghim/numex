#!/usr/bin/env node
/**
 * Start Backlog Processor
 * Starts the Temporal workflow to automatically process backlog items
 */

import { Client } from '@temporalio/client';
import { processBacklogWorkflow, continuousBacklogProcessor } from '../src/temporal/workflows/backlog-processor.workflow.js';
import { config } from '../src/config/index.js';

const PROJECT_ID = 'PVT_kwHOBGK2Jc4BNZNC'; // Project #2
const OWNER = 'morghim';

async function startBacklogProcessor() {
  console.log('🚀 Starting Backlog Processor...\n');

  try {
    // Connect to Temporal
    const client = await Client.connect({
      address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    });

    console.log('✅ Connected to Temporal');

    // Start the backlog processor workflow
    const workflowId = `backlog-processor-${Date.now()}`;
    
    const handle = await client.workflow.start(processBacklogWorkflow, {
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
      workflowId,
      args: [{
        projectId: PROJECT_ID,
        owner: OWNER,
        maxItems: 50,
        autoAssign: true,
      }],
    });

    console.log(`✅ Started workflow: ${workflowId}`);
    console.log(`   Workflow ID: ${handle.workflowId}`);
    console.log(`   Run ID: ${handle.firstExecutionRunId}`);
    console.log(`\n📊 Monitor at: http://localhost:8080/workflows/${handle.workflowId}`);

    // Wait for result
    const result = await handle.result();
    
    console.log('\n✅ Backlog processing complete!');
    console.log(`   Processed: ${result.processed}`);
    console.log(`   Completed: ${result.completed}`);
    console.log(`   Failed: ${result.failed}`);

    await client.connection.close();
  } catch (error: any) {
    console.error('❌ Failed to start backlog processor:', error.message);
    process.exit(1);
  }
}

// Start continuous processor if CONTINUOUS env var is set
if (process.env.CONTINUOUS === 'true') {
  console.log('🔄 Starting continuous backlog processor...');
  // This would run indefinitely
  // In production, you'd want to run this as a service
} else {
  startBacklogProcessor();
}
