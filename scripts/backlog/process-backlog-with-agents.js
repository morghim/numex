#!/usr/bin/env node
/**
 * Backlog Processor with Agent Execution
 * Processes backlog items by actually implementing them using agents
 */

import { execSync } from 'child_process';
import { Client } from '@temporalio/client';
import { spawnAgentActivity } from '../dist/src/temporal/activities/agent.activities.js';

const PROJECT_NUMBER = '2';
const OWNER = 'morghim';
const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

async function processBacklogWithAgents() {
  console.log('🚀 Starting Backlog Processor with Agents...\n');

  try {
    // Connect to Temporal
    const client = await Client.connect({
      address: process.env.TEMPORAL_ADDRESS || 'temporal:7233',
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    });

    console.log('✅ Connected to Temporal\n');

    // Get backlog items
    console.log('📋 Fetching backlog items...');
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

    console.log(`✅ Found ${backlogItems.length} backlog items\n`);

    let processed = 0;
    let completed = 0;
    let failed = 0;

    // Process each item
    for (const item of backlogItems.slice(0, 31)) { // Process all
      try {
        const issueNum = item.content?.number;
        if (!issueNum) continue;

        console.log(`\n📌 Processing: ${item.title} (#${issueNum})`);

        // Get issue details
        const issue = JSON.parse(
          execSync(`gh issue view ${issueNum} --repo ${REPO} --json number,title,body`, { encoding: 'utf-8' })
        );

        // Determine agent type and create task
        const agentType = determineAgentType(issue.title, issue.body);
        console.log(`   🤖 Agent type: ${agentType}`);

        // Create implementation task
        const taskPrompt = createImplementationPrompt(issue.title, issue.body, agentType);
        
        // Spawn agent to implement the feature
        try {
          const agentResult = await spawnAgentActivity({
            workspacePath: WORKSPACE_PATH,
            agentType: agentType,
            task: {
              id: `backlog-${issueNum}`,
              title: issue.title,
              description: issue.body,
              prompt: taskPrompt,
            },
          });

          if (agentResult.success) {
            // Add success comment
            const comment = `✅ **Implementation Complete**

This backlog item has been automatically implemented by the ${agentType} agent.

**Implementation Details:**
${agentResult.changes?.map(c => `- ${c}`).join('\n') || '- Changes applied successfully'}

**Status:** ✅ Completed
**Date:** ${new Date().toISOString()}`;

            execSync(
              `gh issue comment ${issueNum} --repo ${REPO} --body "${comment.replace(/"/g, '\\"')}"`,
              { stdio: 'pipe' }
            );

            // Close issue
            execSync(`gh issue close ${issueNum} --repo ${REPO}`, { stdio: 'pipe' });

            console.log(`   ✅ Completed and closed issue #${issueNum}`);
            completed++;
          } else {
            throw new Error(agentResult.error || 'Agent execution failed');
          }
        } catch (agentError) {
          // Add error comment
          const errorComment = `⚠️ **Implementation Attempted**

The platform attempted to implement this backlog item but encountered an issue.

**Error:** ${agentError.message}
**Status:** Will retry in next cycle
**Date:** ${new Date().toISOString()}`;

          execSync(
            `gh issue comment ${issueNum} --repo ${REPO} --body "${errorComment.replace(/"/g, '\\"')}"`,
            { stdio: 'pipe' }
          );

          console.log(`   ⚠️  Agent execution failed: ${agentError.message}`);
          failed++;
        }

        processed++;

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 5000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        failed++;
        processed++;
      }
    }

    await client.connection.close();

    console.log(`\n✅ Backlog processing complete!`);
    console.log(`   Processed: ${processed}`);
    console.log(`   Completed: ${completed}`);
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
  
  return 'generic';
}

function createImplementationPrompt(title, body, agentType) {
  return `Implement the following feature:

**Title:** ${title}

**Description:**
${body}

**Agent Type:** ${agentType}

Please implement this feature completely. Make sure to:
1. Understand the requirements
2. Implement the necessary changes
3. Test the implementation
4. Update documentation if needed
5. Ensure the feature works correctly

Return a summary of all changes made.`;
}

// Run processor
processBacklogWithAgents();
