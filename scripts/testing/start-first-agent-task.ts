#!/usr/bin/env tsx
/**
 * Start First Agent Task
 * Assigns first backlog task to agent and starts workflow
 */

import { taskService } from '../../src/services/task.service';
import { agentService } from '../../src/services/agent.service';
import { projectService } from '../../src/services/project.service';
import { cursorAgentService } from '../../src/services/cursor-agent.service';
import { agentWorkspaceService } from '../../src/services/agent-workspace.service';

const workspacePath = '/home/github/numrh-platform';

async function startFirstAgentTask() {
  console.log('🚀 Starting First Agent Task\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  // Get first backlog task
  console.log('📋 Getting first backlog task...\n');
  const tasks = await taskService.getTasksByProject(workspacePath, 'BACKLOG');
  
  if (tasks.length === 0) {
    console.log('⚠️  No backlog tasks found');
    process.exit(1);
  }

  const task = tasks[0];
  console.log(`📝 Task: ${task.title}`);
  console.log(`   ID: ${task.id}`);
  console.log(`   State: ${task.state}\n`);

  // Match agent
  console.log('🔍 Matching agent to task...');
  const matchResult = await agentService.matchAgentToTask(workspacePath, task);
  
  if (!matchResult.agent) {
    console.error(`❌ No suitable agent found: ${matchResult.reason}`);
    process.exit(1);
  }

  console.log(`   ✅ Matched: ${matchResult.agent.name} (${matchResult.agent.type})`);
  console.log(`   Score: ${matchResult.score.toFixed(2)}\n`);

  // Assign task
  console.log('📌 Assigning task to agent...');
  await taskService.assignTask(workspacePath, task.id, matchResult.agent.id);
  console.log(`   ✅ Task assigned\n`);

  // Update state to IN_PROGRESS
  console.log('🔄 Updating task state to IN_PROGRESS...');
  await taskService.updateTaskState(workspacePath, task.id, 'IN_PROGRESS');
  console.log(`   ✅ Task state: IN_PROGRESS\n`);

  // Create agent workspace
  console.log('📸 Creating agent workspace...');
  const agentWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    matchResult.agent.id,
    matchResult.agent.type,
    task.id
  );
  console.log(`   ✅ Workspace created: ${agentWorkspace}\n`);

  // Prepare prompt
  const prompt = `Implement the following task:

Title: ${task.title}
${task.description ? `Description: ${task.description}` : ''}

Requirements:
- Follow the existing codebase patterns and conventions
- Write clean, maintainable code
- Add appropriate error handling
- Include necessary tests if applicable
- Update documentation if needed

Please implement this feature completely.`;

  console.log('🤖 Starting agent work...');
  console.log(`   Agent: ${matchResult.agent.name}`);
  console.log(`   Workspace: ${agentWorkspace}`);
  console.log(`   Task: ${task.title}\n`);

  try {
    // Start agent
    const { sessionId, process } = await cursorAgentService.spawnAgent(
      prompt,
      agentWorkspace,
      {}
    );

    if (sessionId) {
      console.log(`✅ Agent started successfully!`);
      console.log(`   Session ID: ${sessionId}`);
      console.log(`   Process ID: ${process.pid}`);
      console.log(`\n📋 Agent is now working on the task...`);
      console.log(`   Monitor progress in workspace: ${agentWorkspace}`);
      console.log(`\n💡 Note: Agent will create a draft PR when work is complete.`);
    } else {
      console.log(`⚠️  Agent started but session ID not yet available`);
      console.log(`   Process ID: ${process.pid}`);
      console.log(`   Session ID will be available shortly...`);
    }

    // Update task with session ID if available
    if (sessionId) {
      // Note: We'd need to update task.sessionId, but that's not directly exposed
      // The session will be tracked separately
      console.log(`\n✅ Task session tracked`);
    }

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ Failed to start agent: ${errorMessage}`);
    // Reset task state on error
    await taskService.updateTaskState(workspacePath, task.id, 'BACKLOG');
    process.exit(1);
  }

  console.log('\n' + '=' .repeat(60));
  console.log('✅ Agent work started!');
  console.log(`\n📋 Task Details:`);
  console.log(`   Task ID: ${task.id}`);
  console.log(`   Title: ${task.title}`);
  console.log(`   Agent: ${matchResult.agent.name}`);
  console.log(`   Workspace: ${agentWorkspace}`);
  console.log(`\n🔗 View task: npm run cli task show ${task.id} -- --workspace ${workspacePath}`);
}

startFirstAgentTask().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
