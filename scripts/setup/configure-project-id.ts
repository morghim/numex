#!/usr/bin/env tsx
/**
 * Configure GitHub Project ID
 * Updates project with GitHub Project ID, Number, and Owner for sync functionality
 */

import { projectService } from '../../src/services/project.service.js';
import { createProjectDatabase } from '../../src/database/db.js';
import { ProjectRepository } from '../../src/database/repositories/project.repository.js';
import { githubCLI } from '../../src/services/github-cli.service.js';

const workspacePath = '/home/github/numrh-platform';
const githubProjectId = 'PVT_kwHOBGK2Jc4BMoCp'; // Numrh Platform development project

async function configureProjectId() {
  console.log('⚙️  Configuring GitHub Project ID, Number, and Owner\n');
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
    console.log(`   Current GitHub Project ID: ${project.githubProjectId || 'Not configured'}`);
    console.log(`   Current GitHub Project Number: ${project.githubProjectNumber || 'Not configured'}`);
    console.log(`   Current GitHub Project Owner: ${project.githubProjectOwner || 'Not configured'}\n`);

    if (project.githubProjectId === githubProjectId && project.githubProjectNumber && project.githubProjectOwner) {
      console.log('✅ Project already configured correctly');
      return;
    }

    console.log(`🔄 Fetching project details from GitHub...`);
    
    // Get project details from GitHub
    const ghProject = await githubCLI.getProject(githubProjectId);
    const projectNumber = ghProject.number;
    const owner = ghProject.owner.login;

    console.log(`   Found: Project #${projectNumber}, Owner: ${owner}\n`);

    console.log(`🔄 Updating project configuration...\n`);

    projectRepo.update(project.id, {
      githubProjectId,
      githubProjectNumber: projectNumber,
      githubProjectOwner: owner,
    });

    console.log('✅ Project updated successfully!');
    console.log(`   Project ID: ${githubProjectId}`);
    console.log(`   Project Number: ${projectNumber}`);
    console.log(`   Project Owner: ${owner}`);
    console.log(`\n📋 Now you can:`);
    console.log(`   - Sync tasks: tsx scripts/sync-task-to-github.ts`);
    console.log(`   - Add to backlog: npm run cli backlog add --workspace ${workspacePath}`);

  } finally {
    dbManager.close();
  }
}

configureProjectId().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
