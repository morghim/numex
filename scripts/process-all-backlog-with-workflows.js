#!/usr/bin/env node
/**
 * Process All Backlog with Workflows
 * Uses Temporal workflows to actually implement features and create PRs
 */

import { execSync } from 'child_process';
import { Client } from '@temporalio/client';

const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

async function processAllBacklog() {
  console.log('🚀 Processing All Backlog with Workflows...\n');

  // Configure git
  execSync(`git config --global user.email "numrh-saas@users.noreply.github.com"`, { stdio: 'pipe' });
  execSync(`git config --global user.name "Numrh Platform"`, { stdio: 'pipe' });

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

    // Ensure workspace exists and is initialized
    try {
      execSync(`mkdir -p ${WORKSPACE_PATH}`, { stdio: 'pipe' });
      
      // Clone repo if needed
      try {
        execSync(`cd ${WORKSPACE_PATH} && git status`, { stdio: 'pipe' });
        console.log('✅ Workspace repository exists');
      } catch {
        console.log('📥 Cloning repository to workspace...');
        execSync(`gh repo clone ${REPO} ${WORKSPACE_PATH}`, { stdio: 'pipe' });
      }
    } catch (error) {
      console.error('⚠️  Workspace setup issue:', error.message);
    }

    let processed = 0;
    let workflowsStarted = 0;
    let failed = 0;

    // Process each issue using agent coordination workflow
    for (const issue of issues) {
      try {
        console.log(`\n📌 Processing: ${issue.title} (#${issue.number})`);

        // Check if PR already exists
        const existingPRs = JSON.parse(
          execSync(`gh pr list --repo ${REPO} --search "issue:${issue.number}" --json number,title,state`, { encoding: 'utf-8' })
        );

        if (existingPRs.length > 0) {
          console.log(`   ✅ PR already exists: #${existingPRs[0].number}`);
          processed++;
          continue;
        }

        // Determine agent type
        const agentType = determineAgentType(issue.title, issue.body || '');
        console.log(`   🤖 Agent: ${agentType}`);

        // Create implementation prompt
        const prompt = `Implement the following feature:

**Title:** ${issue.title}
**Description:** ${issue.body || ''}

Please:
1. Understand the requirements completely
2. Implement the feature in the codebase
3. Test the implementation
4. Ensure code quality
5. Update documentation if needed

Return a detailed summary of all changes made.`;

        // Start agent coordination workflow
        const workflowId = `backlog-${issue.number}-${Date.now()}`;
        
        // Import workflow dynamically
        const { agentCoordinationWorkflow } = await import('../dist/src/temporal/workflows/agent-coordination.workflow.js');
        
        const handle = await client.workflow.start(agentCoordinationWorkflow, {
          taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
          workflowId,
          args: [{
            workspacePath: WORKSPACE_PATH,
            taskId: `backlog-${issue.number}`,
            prompt: prompt,
            triggerCommand: '/implement', // Force PR creation
            agentActivityTimeoutMs: 15 * 60 * 1000, // 15 minutes
            agentProcessTimeoutMs: 15 * 60 * 1000,
          }],
        });

        console.log(`   ✅ Started workflow: ${workflowId}`);
        console.log(`   📊 Monitor: http://localhost:8080/workflows/${workflowId}`);

        workflowsStarted++;
        processed++;

        // Don't wait for completion - let them run in parallel
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 5000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        failed++;
        processed++;
      }
    }

    await client.connection.close();

    console.log(`\n✅ Workflow processing initiated!`);
    console.log(`   Processed: ${processed}`);
    console.log(`   Workflows Started: ${workflowsStarted}`);
    console.log(`   Failed: ${failed}`);
    console.log(`\n📊 Monitor workflows at: http://localhost:8080`);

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
processAllBacklog();
