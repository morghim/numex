#!/usr/bin/env tsx
/**
 * Configure GitHub Project ID
 * Updates project with GitHub Project ID for sync functionality
 */

import { projectService } from '../src/services/project.service';
import { createProjectDatabase } from '../src/database/db';
import { ProjectRepository } from '../src/database/repositories/project.repository';

const workspacePath = '/home/github/numrh-platform';
const githubProjectId = 'PVT_kwHOBGK2Jc4BMoCp'; // Numrh Platform development project

async function configureProjectId() {
  console.log('⚙️  Configuring GitHub Project ID\n');
  console.log('=' .repeat(60) + '\n');

  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    const projectRepo = new ProjectRepository(dbManager);
    const projects = projectRepo.getAll();
    const project = projects.find(p => p.workspacePath === workspacePath);

    if (!project) {
      console.error('❌ Project not found');
      process.exit(1);
    }

    console.log(`📋 Project: ${project.name}`);
    console.log(`   Current GitHub Project ID: ${project.githubProjectId || 'Not configured'}\n`);

    if (project.githubProjectId === githubProjectId) {
      console.log('✅ Project ID already configured correctly');
      return;
    }

    console.log(`🔄 Updating GitHub Project ID to: ${githubProjectId}\n`);

    projectRepo.update(project.id, {
      githubProjectId,
    });

    console.log('✅ Project ID updated successfully!');
    console.log(`\n📋 Now you can sync tasks to GitHub:`);
    console.log(`   tsx scripts/sync-task-to-github.ts`);

  } finally {
    dbManager.close();
  }
}

configureProjectId().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
