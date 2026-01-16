#!/usr/bin/env tsx
/**
 * Test Agent Matching for Task
 */

import { agentService } from '../src/services/agent.service';
import { taskService } from '../src/services/task.service';

const workspacePath = '/home/github/numrh-platform';
const taskId = 'task-1768485286939-k364zgw16';

async function testMatch() {
  console.log('🔍 Testing Agent Matching\n');
  console.log(`Task ID: ${taskId}\n`);

  try {
    // Get task
    const task = await taskService.getTask(workspacePath, taskId);
    if (!task) {
      console.error('❌ Task not found');
      process.exit(1);
    }

    console.log('📋 Task Details:');
    console.log(`   Title: ${task.title}`);
    console.log(`   State: ${task.state}`);
    console.log(`   Files to Modify: ${task.filesToModify?.length || 0}`);
    console.log(`   Files to Read: ${task.filesToRead?.length || 0}`);
    console.log(`   Description length: ${task.description?.length || 0}\n`);

    // Match agent
    console.log('🤖 Matching Agent...\n');
    const match = await agentService.matchAgentToTask(workspacePath, task);

    console.log('📊 Match Result:');
    console.log(`   Agent ID: ${match.agentId || 'NONE'}`);
    console.log(`   Agent Name: ${match.agent?.name || 'NONE'}`);
    console.log(`   Agent Type: ${match.agent?.type || 'NONE'}`);
    console.log(`   Agent Object: ${JSON.stringify(match.agent ? {id: match.agent.id, name: match.agent.name, type: match.agent.type} : null, null, 2)}`);
    console.log(`   Score: ${match.score}`);
    console.log(`   Reason: ${match.reason}\n`);

    if (!match.agentId && !match.agent?.id) {
      console.log('❌ No agent matched!');
      console.log(`   Reason: ${match.reason}`);
      process.exit(1);
    }
    
    // Use agent.id if agentId is missing
    const finalAgentId = match.agentId || match.agent?.id;
    if (finalAgentId) {
      console.log(`✅ Agent ID to use: ${finalAgentId}`);
    }

    console.log('✅ Agent matched successfully!');
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ Error: ${errorMessage}`);
    process.exit(1);
  }
}

testMatch().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
