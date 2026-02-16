#!/usr/bin/env tsx
/**
 * Update Existing Projects with GitHub Project Number and Owner
 * This script updates existing projects that have githubProjectId but are missing
 * githubProjectNumber and githubProjectOwner
 */

import { createProjectDatabase } from '../../src/database/db.js';
import { ProjectRepository } from '../../src/database/repositories/project.repository.js';
import { githubCLI } from '../../src/services/github-cli.service.js';
import { projectService } from '../../src/services/project.service.js';
import * as path from 'path';

interface ProjectToUpdate {
  workspacePath: string;
  projectId: string;
  projectName: string;
  githubProjectId: string | null;
  githubRepo: string;
}

/**
 * Find all projects that need updating
 */
async function findProjectsToUpdate(workspacePaths: string[]): Promise<ProjectToUpdate[]> {
  const projectsToUpdate: ProjectToUpdate[] = [];

  for (const workspacePath of workspacePaths) {
    try {
      const project = await projectService.getProjectByWorkspace(workspacePath);
      if (!project) {
        console.log(`⚠️  No project found in ${workspacePath}`);
        continue;
      }

      // Check if project has ID but missing number or owner
      if (
        project.project.githubProjectId &&
        (!project.project.githubProjectNumber || !project.project.githubProjectOwner)
      ) {
        projectsToUpdate.push({
          workspacePath,
          projectId: project.project.id,
          projectName: project.project.name,
          githubProjectId: project.project.githubProjectId,
          githubRepo: project.project.githubRepo,
        });
        console.log(`📋 Found project to update: ${project.project.name}`);
        console.log(`   Workspace: ${workspacePath}`);
        console.log(`   GitHub Project ID: ${project.project.githubProjectId}`);
        console.log(`   Missing: ${!project.project.githubProjectNumber ? 'Number' : ''} ${!project.project.githubProjectOwner ? 'Owner' : ''}\n`);
      } else if (!project.project.githubProjectId) {
        console.log(`ℹ️  Project ${project.project.name} has no GitHub Project ID configured`);
      } else {
        console.log(`✅ Project ${project.project.name} already has number and owner configured`);
      }
    } catch (error: any) {
      console.error(`❌ Error checking ${workspacePath}: ${error.message}`);
    }
  }

  return projectsToUpdate;
}

/**
 * Update a single project with number and owner
 */
async function updateProject(
  workspacePath: string,
  projectId: string,
  projectName: string,
  githubProjectId: string
): Promise<{ success: boolean; projectNumber?: number; owner?: string; error?: string }> {
  try {
    console.log(`\n🔄 Updating project: ${projectName}`);
    console.log(`   Workspace: ${workspacePath}`);
    console.log(`   Project ID: ${projectId}`);
    console.log(`   GitHub Project ID: ${githubProjectId}`);

    // Get project details from GitHub
    console.log(`   Fetching project details from GitHub...`);
    const ghProject = await githubCLI.getProject(githubProjectId);

    const projectNumber = ghProject.number;
    const owner = ghProject.owner.login;

    console.log(`   ✅ Found: Project #${projectNumber}, Owner: ${owner}`);

    // Update database
    const dbManager = createProjectDatabase(workspacePath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      projectRepo.update(projectId, {
        githubProjectNumber: projectNumber,
        githubProjectOwner: owner,
      });

      console.log(`   ✅ Updated successfully!`);
      dbManager.close();

      return {
        success: true,
        projectNumber,
        owner,
      };
    } catch (dbError: any) {
      dbManager.close();
      throw Object.assign(new Error(`Database update failed: ${dbError.message}`), { cause: dbError });
    }
  } catch (error: any) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`   ❌ Failed: ${errorMessage}`);
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Main function
 */
async function main() {
  console.log('🚀 Update Projects with GitHub Project Number and Owner\n');
  console.log('='.repeat(60) + '\n');

  // Get workspace paths from command line arguments or use default
  const workspacePaths = process.argv.slice(2);

  if (workspacePaths.length === 0) {
    console.log('Usage: tsx scripts/update-projects-with-number-owner.ts <workspace-path1> [workspace-path2] ...');
    console.log('\nExample:');
    console.log('  tsx scripts/update-projects-with-number-owner.ts /home/github/numrh-platform');
    console.log('  tsx scripts/update-projects-with-number-owner.ts /home/github/project1 /home/github/project2');
    process.exit(1);
  }

  // Resolve workspace paths
  const resolvedPaths = workspacePaths.map(p => path.resolve(p));

  // Find projects that need updating
  console.log('📋 Scanning projects...\n');
  const projectsToUpdate = await findProjectsToUpdate(resolvedPaths);

  if (projectsToUpdate.length === 0) {
    console.log('\n✅ No projects need updating!');
    console.log('   All projects either have number and owner configured, or no GitHub Project ID.');
    process.exit(0);
  }

  console.log(`\n📊 Found ${projectsToUpdate.length} project(s) to update\n`);
  console.log('='.repeat(60) + '\n');

  // Update each project
  const results: Array<{ success: boolean; projectNumber?: number; owner?: string; error?: string }> = [];

  for (const project of projectsToUpdate) {
    if (!project.githubProjectId) {
      console.log(`⚠️  Skipping ${project.workspacePath}: No GitHub Project ID`);
      continue;
    }

    const result = await updateProject(
      project.workspacePath,
      project.projectId,
      project.projectName,
      project.githubProjectId
    );
    results.push(result);

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary\n');

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  console.log(`✅ Successfully updated: ${successCount}`);
  console.log(`❌ Failed: ${failCount}\n`);

  if (failCount > 0) {
    console.log('Failed projects:');
    results
      .filter(r => !r.success)
      .forEach((r, index) => {
        const project = projectsToUpdate[index];
        console.log(`   - ${project.projectName} (${project.workspacePath}): ${r.error}`);
      });
  }

  if (successCount > 0) {
    console.log('\n✅ Update complete!');
    console.log('\n📋 Updated projects can now use backlog commands:');
    console.log('   npm run cli backlog add --workspace <workspace-path>');
  }

  process.exit(failCount > 0 ? 1 : 0);
}

// Run
main().catch((error) => {
  console.error('❌ Script failed:', error);
  process.exit(1);
});
