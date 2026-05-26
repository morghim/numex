#!/usr/bin/env tsx
/**
 * Start Agent Work on Tasks
 * Assigns tasks to agents and starts workflow
 */

import { taskService } from '../../src/services/task.service';
import { agentService } from '../../src/services/agent.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

async function startAgentWork() {
  console.log('🚀 Starting Agent Work on Tasks\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  // Get backlog tasks
  console.log('📋 Getting backlog tasks...\n');
  const tasks = await taskService.getTasksByProject(workspacePath, 'BACKLOG');
  
  if (tasks.length === 0) {
    console.log('⚠️  No backlog tasks found');
    console.log('   Please sync from GitHub first:');
    console.log('   npm run cli sync from-github -- --workspace /home/github/numrh-platform\n');
    process.exit(1);
  }

  console.log(`✅ Found ${tasks.length} task(s) in backlog\n`);

  // Get agents
  const agents = await agentService.getAgents(workspacePath, true);
  console.log(`🤖 Found ${agents.length} active agent(s)\n`);

  if (agents.length === 0) {
    console.error('❌ No active agents found');
    process.exit(1);
  }

  // Process first task (or first few tasks)
  const tasksToProcess = tasks.slice(0, 1); // Start with first task
  console.log(`🎯 Processing ${tasksToProcess.length} task(s)...\n`);

  for (const task of tasksToProcess) {
    console.log(`📝 Task: ${task.title}`);
    console.log(`   ID: ${task.id}`);
    console.log(`   State: ${task.state}\n`);

    try {
      // Match agent to task
      console.log('🔍 Matching agent to task...');
      const matchResult = await agentService.matchAgentToTask(workspacePath, task);
      
      if (!matchResult.agent) {
        console.log(`   ⚠️  No suitable agent found: ${matchResult.reason}`);
        console.log(`   💡 Try assigning manually or check agent capabilities\n`);
        continue;
      }

      console.log(`   ✅ Matched: ${matchResult.agent.name} (${matchResult.agent.type})`);
      console.log(`   Score: ${matchResult.score.toFixed(2)}`);
      console.log(`   Reason: ${matchResult.reason}\n`);

      // Assign task to agent
      console.log('📌 Assigning task to agent...');
      await taskService.assignTask(workspacePath, task.id, matchResult.agent.id);
      console.log(`   ✅ Task assigned to ${matchResult.agent.name}\n`);

      // Update task state to READY
      console.log('🔄 Updating task state to READY...');
      await taskService.updateTaskState(workspacePath, task.id, 'READY');
      console.log(`   ✅ Task state: READY\n`);

      console.log('✅ Task prepared for agent work!');
      console.log(`\n📋 Next steps:`);
      console.log(`   1. Start workflow:`);
      console.log(`      npm run cli workflow start agent-coordination \\`);
      console.log(`        --workspace ${workspacePath} \\`);
      console.log(`        --task-id ${task.id} \\`);
      console.log(`        --prompt "Implement: ${task.title}"`);
      console.log(`\n   2. Or add comment to GitHub issue:`);
      if (task.githubIssueNumber) {
        console.log(`      https://github.com/${project.project.githubRepo}/issues/${task.githubIssueNumber}`);
        console.log(`      Comment: "@agent start working on this"`);
      }
      console.log();

    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`   ❌ Failed: ${errorMessage}\n`);
    }
  }

  console.log('=' .repeat(60));
  console.log('✅ Agent work preparation completed!');
}

startAgentWork().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
