#!/usr/bin/env tsx
/**
 * Link Tasks to GitHub Issues
 * Links local tasks to GitHub issues by issue number
 */

import { taskService } from '../../src/services/task.service';
import { projectService } from '../../src/services/project.service';
import { githubCLI } from '../../src/services/github-cli.service';
import { createProjectDatabase } from '../../src/database/db';
import { TaskRepository } from '../../src/database/repositories/task.repository';

const workspacePath = '/home/github/numrh-platform';

async function linkTasksToGitHub() {
  console.log('🔗 Linking Tasks to GitHub Issues\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project || !project.project.githubProjectId) {
    console.error('❌ Project or GitHub Project ID not found');
    process.exit(1);
  }

  const repo = project.project.githubRepo;
  const projectId = project.project.githubProjectId;

  console.log(`📋 Project: ${project.project.name}`);
  console.log(`   Repo: ${repo}`);
  console.log(`   Project ID: ${projectId}\n`);

  // Get tasks with GitHub issue numbers but no githubItemId
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    const taskRepo = new TaskRepository(dbManager);
    const allTasks = taskRepo.getByProject(project.project.id);

    const tasksToLink = allTasks.filter(t => 
      t.githubIssueNumber && !t.githubItemId
    );

    console.log(`📋 Found ${tasksToLink.length} task(s) to link\n`);

    if (tasksToLink.length === 0) {
      console.log('✅ All tasks are already linked');
      return;
    }

    // Get project items to find item IDs
    console.log('🔍 Fetching GitHub project items...\n');
    const projectItems = await githubCLI.listProjectItems(projectId);

    let linkedCount = 0;

    for (const task of tasksToLink) {
      if (!task.githubIssueNumber) continue;

      console.log(`🔗 Linking task: ${task.title}`);
      console.log(`   Issue: #${task.githubIssueNumber}`);

      // Find matching project item
      const matchingItem = projectItems.find(item => 
        item.content.number === task.githubIssueNumber
      );

      if (matchingItem) {
        // Update task with githubItemId
        taskRepo.update(task.id, {
          githubItemId: matchingItem.id,
        });

        console.log(`   ✅ Linked to item: ${matchingItem.id}`);
        linkedCount++;
      } else {
        console.log(`   ⚠️  Issue #${task.githubIssueNumber} not found in project`);
      }
      console.log();
    }

    console.log('=' .repeat(60));
    console.log(`✅ Linked ${linkedCount} task(s) to GitHub`);
    console.log(`\n📋 Now sync states:`);
    console.log(`   tsx scripts/sync-task-to-github.ts`);

  } finally {
    dbManager.close();
  }
}

linkTasksToGitHub().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
