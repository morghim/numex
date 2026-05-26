#!/usr/bin/env tsx
/**
 * Create a test task
 */

import { taskService } from '../../src/services/task.service';
import { projectService } from '../../src/services/project.service';

async function createTestTask() {
  const workspacePath = '/home/github/numrh-platform';
  
  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('Project not found');
    process.exit(1);
  }

  console.log('Creating test task...');
  console.log('Project ID:', project.project.id);

  // Create a test task
  const task = await taskService.createTask(workspacePath, {
    projectId: project.project.id,
    title: 'Test Task: Implement Feature X',
    description: 'This is a test task to verify the system works correctly.',
    state: 'BACKLOG',
    priority: 'medium',
  });

  console.log('✅ Test task created:');
  console.log('   ID:', task.id);
  console.log('   Title:', task.title);
  console.log('   State:', task.state);
  console.log('\nYou can view it with:');
  console.log(`   npm run cli task show ${task.id} -- --workspace ${workspacePath}`);
}

createTestTask().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
