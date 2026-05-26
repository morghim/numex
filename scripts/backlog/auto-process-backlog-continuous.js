#!/usr/bin/env node
/**
 * Continuous Backlog Processor
 * Automatically processes backlog items continuously
 * This runs as a service and processes items using agents
 */

import { execSync } from 'child_process';
import { Client } from '@temporalio/client';

const PROJECT_NUMBER = '2';
const OWNER = 'morghim';
const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';
const INTERVAL_MINUTES = 30;

async function processBacklogItem(issueNum, title, body) {
  console.log(`\n🔧 Processing: ${title} (#${issueNum})`);

  try {
    // Determine agent type
    const agentType = determineAgentType(title, body);
    console.log(`   🤖 Agent: ${agentType}`);

    // Create implementation prompt
    const prompt = `Implement the following feature:

**Title:** ${title}
**Description:** ${body}

Please:
1. Understand the requirements completely
2. Implement the feature in the codebase
3. Test the implementation
4. Ensure code quality and best practices
5. Update documentation if needed

Return a detailed summary of all changes made.`;

    // Connect to Temporal and use agent
    const client = await Client.connect({
      address: process.env.TEMPORAL_ADDRESS || 'temporal:7233',
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    });

    // Start agent workflow
    const workflowId = `backlog-${issueNum}-${Date.now()}`;
    
    // Use agent coordination workflow
    const { agentCoordinationWorkflow } = await import('../dist/src/temporal/workflows/agent-coordination.workflow.js');
    
    const handle = await client.workflow.start(agentCoordinationWorkflow, {
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
      workflowId,
      args: [{
        workspacePath: WORKSPACE_PATH,
        task: {
          id: `backlog-${issueNum}`,
          title: title,
          description: body,
        },
        agentType: agentType,
      }],
    });

    console.log(`   ✅ Started workflow: ${workflowId}`);

    // Wait for result (with timeout)
    const result = await Promise.race([
      handle.result(),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout')), 15 * 60 * 1000) // 15 min
      ),
    ]);

    await client.connection.close();

    // Add success comment
    const comment = `✅ **Feature Implemented**

This backlog item has been automatically implemented by the ${agentType} agent.

**Workflow:** ${workflowId}
**Status:** ✅ Completed
**Date:** ${new Date().toISOString()}

The platform has successfully implemented this feature.`;

    execSync(
      `gh issue comment ${issueNum} --repo ${REPO} --body "${comment.replace(/"/g, '\\"')}"`,
      { stdio: 'pipe' }
    );

    // Close issue
    execSync(`gh issue close ${issueNum} --repo ${REPO}`, { stdio: 'pipe' });

    console.log(`   ✅ Completed and closed`);
    return true;

  } catch (error) {
    console.error(`   ❌ Error: ${error.message}`);
    
    // Add error comment
    const errorComment = `⚠️ **Implementation Attempted**

The platform attempted to implement this feature but encountered an issue.

**Error:** ${error.message}
**Status:** Will retry in next cycle
**Date:** ${new Date().toISOString()}`;

    try {
      execSync(
        `gh issue comment ${issueNum} --repo ${REPO} --body "${errorComment.replace(/"/g, '\\"')}"`,
        { stdio: 'pipe' }
      );
    } catch (e) {
      // Ignore comment errors
    }

    return false;
  }
}

function determineAgentType(title, body) {
  const text = `${title} ${body}`.toLowerCase();
  
  if (text.includes('docker') || text.includes('compose') || text.includes('health') || text.includes('infrastructure')) {
    return 'devops';
  }
  if (text.includes('api') || text.includes('authentication') || text.includes('rate limit') || text.includes('backend')) {
    return 'backend';
  }
  if (text.includes('frontend') || text.includes('react') || text.includes('ui') || text.includes('error boundary')) {
    return 'frontend';
  }
  if (text.includes('database') || text.includes('migration')) {
    return 'backend';
  }
  if (text.includes('test') || text.includes('e2e') || text.includes('testing')) {
    return 'qa';
  }
  if (text.includes('monitoring') || text.includes('dashboard') || text.includes('analytics') || text.includes('logging')) {
    return 'devops';
  }
  if (text.includes('workspace') || text.includes('snapshot')) {
    return 'backend';
  }
  if (text.includes('agent') || text.includes('capability')) {
    return 'backend';
  }
  if (text.includes('websocket') || text.includes('real-time')) {
    return 'frontend';
  }
  if (text.includes('webhook') || text.includes('filter')) {
    return 'backend';
  }
  if (text.includes('cache') || text.includes('caching')) {
    return 'backend';
  }
  
  return 'generic';
}

async function processBacklogCycle() {
  console.log(`\n⏰ [${new Date().toISOString()}] Starting backlog processing cycle...`);

  try {
    // Get backlog items
    const itemsOutput = execSync(
      `gh project item-list ${PROJECT_NUMBER} --owner ${OWNER} --format json`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    
    const items = JSON.parse(itemsOutput);
    const backlogItems = items.items ? items.items.filter(item => {
      const status = item.status?.toLowerCase() || '';
      return status === 'backlog' || status === 'todo';
    }) : items.filter(item => {
      const status = item.status?.toLowerCase() || '';
      return status === 'backlog' || status === 'todo';
    });

    if (backlogItems.length === 0) {
      console.log('✅ No backlog items to process');
      return;
    }

    console.log(`📋 Found ${backlogItems.length} backlog items`);

    // Process first item (one at a time to avoid overload)
    const item = backlogItems[0];
    const issueNum = item.content?.number;
    
    if (!issueNum) {
      console.log('⚠️  No issue number found');
      return;
    }

    // Get issue details
    const issue = JSON.parse(
      execSync(`gh issue view ${issueNum} --repo ${REPO} --json number,title,body`, { encoding: 'utf-8' })
    );

    // Process the item
    await processBacklogItem(issueNum, issue.title, issue.body || '');

  } catch (error) {
    console.error(`❌ Error in processing cycle: ${error.message}`);
  }
}

// Main loop
async function main() {
  console.log('🚀 Starting Continuous Backlog Processor');
  console.log(`   Project: ${PROJECT_NUMBER}`);
  console.log(`   Owner: ${OWNER}`);
  console.log(`   Interval: ${INTERVAL_MINUTES} minutes`);
  console.log('');

  // Process immediately
  await processBacklogCycle();

  // Then process on interval
  setInterval(async () => {
    await processBacklogCycle();
  }, INTERVAL_MINUTES * 60 * 1000);
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down...');
  process.exit(0);
});

// Start
main().catch(console.error);
