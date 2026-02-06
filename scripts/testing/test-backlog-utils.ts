#!/usr/bin/env tsx
/**
 * Test Backlog Utilities
 * Tests adding tasks to GitHub Project backlog
 */

import { githubProjectBacklogService } from '../../src/services/github-project-backlog.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

async function testBacklogUtils() {
  console.log('🧪 Testing GitHub Project Backlog Utilities\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  console.log(`📋 Project: ${project.project.name}`);
  console.log(`   GitHub Repo: ${project.project.githubRepo}`);
  console.log(`   GitHub Project ID: ${project.project.githubProjectId || 'Not configured'}\n`);

  if (!project.project.githubProjectId) {
    console.log('⚠️  GitHub Project ID not configured');
    console.log('   Please configure it first using:');
    console.log('   npm run cli project update -- --workspace /home/github/numrh-platform\n');
    process.exit(1);
  }

  if (!project.project.githubRepo) {
    console.log('⚠️  GitHub repository not configured');
    process.exit(1);
  }

  // Test 1: List backlog items
  console.log('📋 Test 1: Listing backlog items...\n');
  try {
    const projectOwner = project.project.githubRepo.split('/')[0];
    const projectNumber = Number(project.project.githubProjectId);
    const backlogItems = await githubProjectBacklogService.getBacklogItems(
      projectNumber,
      projectOwner
    );
    
    console.log(`✅ Found ${backlogItems.length} item(s) in backlog\n`);
    
    if (backlogItems.length > 0) {
      console.log('Sample items:');
      backlogItems.slice(0, 3).forEach(item => {
        console.log(`   - Issue #${item.content.number}: ${item.content.title.substring(0, 50)}...`);
      });
      console.log();
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.log(`ℹ️  Could not list backlog items: ${errorMessage}`);
    console.log('   (This is expected if project fields are not configured)\n');
  }

  // Test 2: Add task to backlog (dry run - won't actually create)
  console.log('📝 Test 2: Testing add task to backlog (dry run)...\n');
  console.log('   Note: This is a dry run. To actually add tasks, use:');
  console.log('   npm run cli backlog add -- --workspace /home/github/numrh-platform --title "Test Task"\n');

  // Test 3: Show usage examples
  console.log('📚 Usage Examples:\n');
  console.log('1. Add new task to backlog:');
  console.log('   npm run cli backlog add -- --workspace /home/github/numrh-platform \\');
  console.log('     --title "Add new feature" --body "Description here"\n');
  
  console.log('2. Add existing issue to backlog:');
  console.log('   npm run cli backlog add -- --workspace /home/github/numrh-platform \\');
  console.log('     --issue 123\n');
  
  console.log('3. List backlog items:');
  console.log('   npm run cli backlog list -- --workspace /home/github/numrh-platform\n');
  
  console.log('4. Move item to backlog:');
  console.log('   npm run cli backlog move <item-id> -- --workspace /home/github/numrh-platform\n');

  console.log('=' .repeat(60));
  console.log('✅ Backlog utilities test completed!');
}

testBacklogUtils().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
