#!/usr/bin/env node
/**
 * Create PRs for All Backlog Issues
 * Creates pull requests implementing each backlog feature
 */

import { execSync } from 'child_process';
import { Client } from '@temporalio/client';
import { agentCoordinationWorkflow } from '../dist/src/temporal/workflows/agent-coordination.workflow.js';

const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

async function createPRsForBacklog() {
  console.log('🚀 Creating PRs for All Backlog Issues...\n');

  try {
    // Connect to Temporal
    const client = await Client.connect({
      address: process.env.TEMPORAL_ADDRESS || 'temporal:7233',
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    });

    console.log('✅ Connected to Temporal\n');

    // Get all open issues
    console.log('📋 Fetching open issues...');
    const issues = JSON.parse(
      execSync(`gh issue list --repo ${REPO} --state open --limit 50 --json number,title,body`, { encoding: 'utf-8' })
    );

    console.log(`✅ Found ${issues.length} open issues\n`);

    let processed = 0;
    let prsCreated = 0;
    let failed = 0;

    // Process each issue
    for (const issue of issues) {
      try {
        console.log(`\n📌 Processing: ${issue.title} (#${issue.number})`);

        // Determine agent type
        const agentType = determineAgentType(issue.title, issue.body || '');
        console.log(`   🤖 Agent: ${agentType}`);

        // Create task for agent
        const task = {
          id: `backlog-${issue.number}`,
          title: issue.title,
          description: issue.body || '',
        };

        // Start agent coordination workflow
        const workflowId = `backlog-${issue.number}-${Date.now()}`;
        
        const handle = await client.workflow.start(agentCoordinationWorkflow, {
          taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
          workflowId,
          args: [{
            workspacePath: WORKSPACE_PATH,
            task: task,
            agentType: agentType,
            issueNumber: issue.number,
            repo: REPO,
          }],
        });

        console.log(`   ✅ Started workflow: ${workflowId}`);
        console.log(`   📊 Monitor: http://localhost:8080/workflows/${workflowId}`);

        // Wait for result (with timeout)
        try {
          const result = await Promise.race([
            handle.result(),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Timeout after 20 minutes')), 20 * 60 * 1000)
            ),
          ]);

          if (result && result.prUrl) {
            console.log(`   ✅ PR created: ${result.prUrl}`);
            prsCreated++;
          } else {
            console.log(`   ⚠️  Workflow completed but no PR URL`);
          }

        } catch (timeoutError) {
          console.log(`   ⏳ Workflow running (timeout), will check later`);
          // Workflow is still running, that's okay
        }

        processed++;

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 10000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        failed++;
        processed++;
      }
    }

    await client.connection.close();

    console.log(`\n✅ Processing complete!`);
    console.log(`   Processed: ${processed}`);
    console.log(`   PRs Created: ${prsCreated}`);
    console.log(`   Failed: ${failed}`);

  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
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

// Run
createPRsForBacklog();
