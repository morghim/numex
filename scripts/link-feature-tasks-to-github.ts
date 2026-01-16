#!/usr/bin/env tsx
/**
 * Link Feature Enhancement Tasks to GitHub Issues
 * Links the 5 feature tasks to their GitHub issues (#179-183)
 */

import { createProjectDatabase } from '../src/database/db';
import { TaskRepository } from '../src/database/repositories/task.repository';
import { githubCLI } from '../src/services/github-cli.service';
import { projectService } from '../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

// Map of issue numbers to task titles (partial match)
const issueTaskMap: Record<number, string> = {
  179: 'Advanced Analytics',
  180: 'Advanced Payment Provider',
  181: 'AI-Powered Inventory',
  182: 'Advanced Multi-Tenant Resource',
  183: 'Intelligent Customer Service',
};

async function linkFeatureTasks() {
  console.log('🔗 Linking Feature Tasks to GitHub Issues\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project || !project.project.githubProjectId) {
    console.error('❌ Project or GitHub Project ID not found');
    process.exit(1);
  }

  const projectId = project.project.githubProjectId;
  const repo = project.project.githubRepo;

  console.log(`📋 Project: ${project.project.name}`);
  console.log(`   Repo: ${repo}`);
  console.log(`   Project ID: ${projectId}\n`);

  // Get GitHub project items (use project number, not ID)
  console.log('🔍 Fetching GitHub project items...\n');
  // Get project number from project ID
  const projectsData = await githubCLI.listProjects('morghim');
  const projects = projectsData.projects || projectsData;
  const ghProject = projects.find((p: any) => p.id === projectId);
  
  if (!ghProject) {
    console.error('❌ GitHub project not found');
    process.exit(1);
  }

  const projectNumber = ghProject.number;
  console.log(`   Project Number: ${projectNumber}\n`);
  
  const projectItemsData = await githubCLI.listProjectItems(projectNumber.toString(), 'morghim');
  const projectItems = Array.isArray(projectItemsData) ? projectItemsData : (projectItemsData.items || []);

  // Get tasks
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    const taskRepo = new TaskRepository(dbManager);
    const allTasks = taskRepo.getByProject(project.project.id);

    console.log(`📋 Processing ${allTasks.length} task(s)...\n`);

    let linkedCount = 0;

    // Link by issue number
    for (const [issueNum, titleKeyword] of Object.entries(issueTaskMap)) {
      const issueNumber = parseInt(issueNum, 10);
      
      // Find GitHub item
      const githubItem = projectItems.find(item => item.content.number === issueNumber);
      
      if (!githubItem) {
        console.log(`⚠️  Issue #${issueNumber} not found in project`);
        continue;
      }

      // Find matching task
      const matchingTask = allTasks.find(task => 
        task.title.includes(titleKeyword) && 
        (!task.githubItemId || task.githubIssueNumber !== issueNumber)
      );

      if (matchingTask) {
        console.log(`🔗 Linking: ${matchingTask.title}`);
        console.log(`   Issue: #${issueNumber}`);
        console.log(`   Item ID: ${githubItem.id}`);

        taskRepo.update(matchingTask.id, {
          githubItemId: githubItem.id,
          githubIssueNumber: issueNumber,
        });

        console.log(`   ✅ Linked\n`);
        linkedCount++;
      } else {
        console.log(`⚠️  No matching task found for issue #${issueNumber}\n`);
      }
    }

    console.log('=' .repeat(60));
    console.log(`✅ Linked ${linkedCount} task(s) to GitHub issues`);
    
    if (linkedCount > 0) {
      console.log(`\n📋 Now sync states:`);
      console.log(`   tsx scripts/sync-task-to-github.ts`);
    }

  } finally {
    dbManager.close();
  }
}

linkFeatureTasks().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
