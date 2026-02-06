#!/usr/bin/env tsx
/**
 * Sync Task State to GitHub
 * Syncs current task states to GitHub Project
 */

import { taskService } from '../../src/services/task.service';
import { githubSyncService } from '../../src/services/github-sync.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

async function syncTasksToGitHub() {
  console.log('🔄 Syncing Task States to GitHub\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  if (!project.project.githubProjectId) {
    console.error('❌ GitHub Project ID not configured');
    process.exit(1);
  }

  // Get tasks that are IN_PROGRESS or READY
  const inProgressTasks = await taskService.getTasksByProject(workspacePath, 'IN_PROGRESS');
  const readyTasks = await taskService.getTasksByProject(workspacePath, 'READY');

  const tasksToSync = [...inProgressTasks, ...readyTasks].filter(t => t.githubItemId);

  console.log(`📋 Found ${tasksToSync.length} task(s) to sync\n`);

  if (tasksToSync.length === 0) {
    console.log('ℹ️  No tasks to sync');
    return;
  }

  for (const task of tasksToSync) {
    console.log(`🔄 Syncing: ${task.title}`);
    console.log(`   State: ${task.state}`);
    console.log(`   Issue: #${task.githubIssueNumber || 'N/A'}`);
    
    try {
      await githubSyncService.syncTaskStateToGitHub(workspacePath, task.id);
      console.log(`   ✅ Synced\n`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.log(`   ❌ Failed: ${errorMessage}\n`);
    }

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('=' .repeat(60));
  console.log('✅ Sync completed!');
}

syncTasksToGitHub().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
