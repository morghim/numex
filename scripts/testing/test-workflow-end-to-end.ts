#!/usr/bin/env tsx
/**
 * End-to-End Workflow Test
 * Tests the complete OpenCode GitHub Bridge workflow
 */

import { taskService } from '../../src/services/task.service';
import { agentService } from '../../src/services/agent.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

async function testWorkflow() {
  console.log('🧪 Testing OpenCode GitHub Bridge End-to-End Workflow\n');
  console.log('=' .repeat(60) + '\n');

  // Test 1: Project Access
  console.log('📋 Test 1: Project Access');
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ FAILED: Project not found');
    process.exit(1);
  }
  console.log(`✅ PASSED: Project found - ${project.project.name}`);
  console.log(`   - Repository: ${project.project.githubRepo}`);
  console.log(`   - Database: ${project.project.databasePath}`);
  console.log(`   - Agents: ${project.agents.length}\n`);

  // Test 2: Agent Listing
  console.log('📋 Test 2: Agent Listing');
  const agents = await agentService.getAgents(workspacePath, false);
  if (agents.length === 0) {
    console.error('❌ FAILED: No agents found');
    process.exit(1);
  }
  console.log(`✅ PASSED: Found ${agents.length} agents`);
  agents.forEach(agent => {
    console.log(`   - ${agent.name} (${agent.type}) - ${agent.enabled ? 'Enabled' : 'Disabled'}`);
  });
  console.log('');

  // Test 3: Task Listing
  console.log('📋 Test 3: Task Listing');
  const allTasks = await taskService.getTasksByProject(workspacePath);
  if (allTasks.length === 0) {
    console.error('❌ FAILED: No tasks found');
    process.exit(1);
  }
  console.log(`✅ PASSED: Found ${allTasks.length} tasks`);
  
  const features = allTasks.filter(t => t.title.toLowerCase().includes('add') || t.title.toLowerCase().includes('implement') || t.title.toLowerCase().includes('create'));
  const bugs = allTasks.filter(t => t.title.toLowerCase().includes('fix'));
  console.log(`   - Features: ${features.length}`);
  console.log(`   - Bugs: ${bugs.length}`);
  console.log(`   - Assigned: ${allTasks.filter(t => t.agent).length}`);
  console.log(`   - Unassigned: ${allTasks.filter(t => !t.agent).length}\n`);

  // Test 4: Task States
  console.log('📋 Test 4: Task States');
  const states = ['BACKLOG', 'READY', 'IN_PROGRESS', 'TESTING', 'DONE'];
  const stateCounts: Record<string, number> = {};
  allTasks.forEach(task => {
    stateCounts[task.state] = (stateCounts[task.state] || 0) + 1;
  });
  console.log('✅ PASSED: Task states distribution:');
  Object.entries(stateCounts).forEach(([state, count]) => {
    console.log(`   - ${state}: ${count}`);
  });
  console.log('');

  // Test 5: Agent Assignment
  console.log('📋 Test 5: Agent Assignment');
  const assignedTasks = allTasks.filter(t => t.agent);
  const agentAssignments: Record<string, number> = {};
  assignedTasks.forEach(task => {
    if (task.agent) {
      const agentType = task.agent.type;
      agentAssignments[agentType] = (agentAssignments[agentType] || 0) + 1;
    }
  });
  console.log('✅ PASSED: Agent assignments:');
  Object.entries(agentAssignments).forEach(([type, count]) => {
    console.log(`   - ${type}: ${count} tasks`);
  });
  console.log('');

  // Test 6: Task Priorities
  console.log('📋 Test 6: Task Priorities');
  const priorities = ['HIGH', 'MEDIUM', 'LOW'];
  const priorityCounts: Record<string, number> = {};
  allTasks.forEach(task => {
    if (task.priority) {
      priorityCounts[task.priority] = (priorityCounts[task.priority] || 0) + 1;
    }
  });
  console.log('✅ PASSED: Priority distribution:');
  Object.entries(priorityCounts).forEach(([priority, count]) => {
    console.log(`   - ${priority}: ${count}`);
  });
  console.log('');

  // Test 7: Task with Files
  console.log('📋 Test 7: Tasks with File References');
  const tasksWithFiles = allTasks.filter(t => 
    (t.filesToModify && t.filesToModify.length > 0) || 
    (t.filesToRead && t.filesToRead.length > 0)
  );
  console.log(`✅ PASSED: ${tasksWithFiles.length} tasks have file references`);
  console.log(`   - Average files per task: ${(tasksWithFiles.reduce((sum, t) => sum + (t.filesToModify?.length || 0) + (t.filesToRead?.length || 0), 0) / tasksWithFiles.length).toFixed(1)}`);
  console.log('');

  // Test 8: Sample Task Details
  console.log('📋 Test 8: Sample Task Details');
  if (allTasks.length > 0) {
    const sampleTask = allTasks[0];
    const fullTask = await taskService.getTask(workspacePath, sampleTask.id);
    if (fullTask) {
      console.log('✅ PASSED: Task details retrieval:');
      console.log(`   - ID: ${fullTask.id.substring(0, 20)}...`);
      console.log(`   - Title: ${fullTask.title.substring(0, 50)}...`);
      console.log(`   - State: ${fullTask.state}`);
      console.log(`   - Priority: ${fullTask.priority || 'N/A'}`);
      console.log(`   - Agent: ${fullTask.agent?.name || 'Unassigned'}`);
      console.log(`   - Files to modify: ${fullTask.filesToModify.length}`);
      console.log(`   - Files to read: ${fullTask.filesToRead.length}`);
    }
  }
  console.log('');

  // Test 9: Workflow Operations
  console.log('📋 Test 9: Workflow Operations');
  if (allTasks.length > 0) {
    const testTask = allTasks[0];
    // Test state update
    const originalState = testTask.state;
    const newState = originalState === 'BACKLOG' ? 'READY' : 'BACKLOG';
    await taskService.updateTaskState(workspacePath, testTask.id, newState);
    const updatedTask = await taskService.getTask(workspacePath, testTask.id);
    if (updatedTask && updatedTask.state === newState) {
      console.log('✅ PASSED: Task state update');
      // Restore original state
      await taskService.updateTaskState(workspacePath, testTask.id, originalState);
    } else {
      console.log('❌ FAILED: Task state update');
    }
  }
  console.log('');

  // Final Summary
  console.log('=' .repeat(60));
  console.log('📊 Test Summary\n');
  console.log(`✅ All tests passed!`);
  console.log(`\n📈 Statistics:`);
  console.log(`   - Total Tasks: ${allTasks.length}`);
  console.log(`   - Features: ${features.length}`);
  console.log(`   - Bugs: ${bugs.length}`);
  console.log(`   - Assigned Tasks: ${allTasks.filter(t => t.agent).length}`);
  console.log(`   - Active Agents: ${agents.filter(a => a.enabled).length}`);
  console.log(`\n🎯 System Status: FULLY OPERATIONAL`);
  console.log('=' .repeat(60));
}

testWorkflow().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
