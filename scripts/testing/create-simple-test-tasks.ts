#!/usr/bin/env tsx
/**
 * Create simple test tasks for end-to-end testing
 */

import { taskService } from '../../src/services/task.service';
import { projectService } from '../../src/services/project.service';
import { createProjectDatabase } from '../../src/database/db';
import { ProjectRepository } from '../../src/database/repositories/project.repository';
import path from 'path';

async function createSimpleTestTasks() {
  const workspacePath = path.resolve('./workspaces/numrh-platform');
  
  console.log('🚀 Creating simple test tasks for end-to-end testing\n');
  console.log(`Workspace: ${workspacePath}\n`);

  // Initialize database
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    // Get or create project
    const projectRepo = new ProjectRepository(dbManager);
    let project = projectRepo.getAll().find(p => {
      const storedPath = path.resolve(p.workspacePath);
      return storedPath === workspacePath;
    });

    if (!project) {
      console.log('📋 Creating project...');
      const projectId = `project-${Date.now()}`;
      project = projectRepo.create({
        id: projectId,
        name: 'Numrh Platform',
        githubRepo: 'test/test-repo', // Placeholder
        workspacePath: workspacePath,
        databasePath: path.join(workspacePath, '.opencode', 'database.db'),
        snapshotsDir: path.join(workspacePath, '.opencode', 'snapshots'),
        sessionsFile: path.join(workspacePath, '.opencode', 'sessions.json'),
      });
      console.log(`✅ Project created: ${project.id}\n`);
    } else {
      console.log(`✅ Using existing project: ${project.id}\n`);
    }

    // Create simple test tasks
    const testTasks = [
      {
        title: 'Test Task 1: Simple Code Fix',
        description: 'Fix a typo in README.md file. Change "exmaple" to "example".',
        state: 'BACKLOG',
        priority: 'low',
        filesToModify: ['README.md'],
      },
      {
        title: 'Test Task 2: Add Comment',
        description: 'Add a comment to the main entry point file explaining what it does.',
        state: 'BACKLOG',
        priority: 'medium',
        filesToModify: ['src/index.ts'],
      },
      {
        title: 'Test Task 3: Update Documentation',
        description: 'Update the package.json description field with a better description.',
        state: 'BACKLOG',
        priority: 'low',
        filesToModify: ['package.json'],
      },
    ];

    console.log('📝 Creating test tasks...\n');

    const createdTasks = [];
    for (const taskData of testTasks) {
      try {
        const task = await taskService.createTask(workspacePath, {
          projectId: project.id,
          title: taskData.title,
          description: taskData.description,
          state: taskData.state,
          priority: taskData.priority,
          filesToModify: taskData.filesToModify,
        });

        createdTasks.push(task);
        console.log(`   ✅ ${task.title}`);
        console.log(`      ID: ${task.id}`);
        console.log(`      State: ${task.state}\n`);
      } catch (error: any) {
        console.error(`   ❌ Failed to create task "${taskData.title}": ${error.message}\n`);
      }
    }

    console.log(`\n✅ Created ${createdTasks.length} test task(s)\n`);

    if (createdTasks.length > 0) {
      console.log('📋 Next steps:\n');
      console.log('1. List tasks:');
      console.log(`   npx tsx src/cli/index.ts task list --workspace ./workspaces/numrh-platform\n`);
      
      console.log('2. Start a task:');
      console.log(`   npx tsx src/cli/index.ts task start ${createdTasks[0].id} --workspace ./workspaces/numrh-platform\n`);
      
      console.log('3. Watch logs (in another terminal):');
      console.log(`   docker compose logs -f temporal-worker\n`);
      
      console.log('4. Analyze task progress:');
      console.log(`   npx tsx src/cli/index.ts task analyze ${createdTasks[0].id} --workspace ./workspaces/numrh-platform\n`);
    }
  } finally {
    dbManager.close();
  }
}

createSimpleTestTasks().catch((error) => {
  console.error('❌ Failed:', error);
  if (error.stack) {
    console.error(error.stack);
  }
  process.exit(1);
});
