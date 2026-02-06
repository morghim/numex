#!/usr/bin/env tsx
/**
 * Non-interactive project initialization
 * Usage: tsx scripts/init-project.ts <name> <github-repo> <workspace-path> [github-project-id]
 */

import { promises as fs } from 'fs';
import path from 'path';
import { analyzeCodebase } from '../../src/services/codebase-analysis.service';
import { setupAgents } from '../../src/services/agent-setup.service';
import { projectService } from '../../src/services/project.service';

async function initProject(
  name: string,
  githubRepo: string,
  workspacePath: string,
  githubProjectId?: string
) {
  console.log('🚀 Initializing project:', name);
  console.log('📁 Workspace:', workspacePath);
  console.log('🔗 GitHub Repo:', githubRepo);
  console.log('');

  const resolvedWorkspacePath = path.resolve(workspacePath);

  // Verify workspace exists
  try {
    await fs.access(resolvedWorkspacePath);
    console.log('✅ Workspace path exists');
  } catch {
    console.error('❌ Workspace path does not exist:', resolvedWorkspacePath);
    process.exit(1);
  }

  // Analyze codebase
  console.log('\n🔍 Analyzing codebase...');
  let analysis;
  try {
    analysis = await analyzeCodebase(resolvedWorkspacePath);
    console.log('✅ Codebase analyzed');
    console.log(`   - Language: ${analysis.primaryLanguage}`);
    console.log(`   - Framework: ${analysis.framework || 'Unknown'}`);
    console.log(`   - Package Manager: ${analysis.packageManager}`);
    console.log(`   - Total Files: ${analysis.totalFiles}`);
  } catch (error: any) {
    console.error(`❌ Failed to analyze codebase: ${error.message}`);
    console.error(error.stack);
    process.exit(1);
  }

  // Setup agents
  console.log('\n🤖 Setting up agents...');
  let agents;
  try {
    agents = await setupAgents(resolvedWorkspacePath, analysis);
    console.log(`✅ ${agents.length} agents configured`);
    agents.forEach((agent) => {
      console.log(`   - ${agent.name} (${agent.type})`);
    });
  } catch (error: any) {
    console.error(`❌ Failed to setup agents: ${error.message}`);
    console.error(error.stack);
    process.exit(1);
  }

  // Create project
  console.log('\n💾 Creating project structure...');
  try {
    const result = await projectService.createProject(
      name,
      githubRepo,
      resolvedWorkspacePath,
      githubProjectId || null,
      null, // githubProjectNumber
      githubRepo.split('/')[0] ?? null, // githubProjectOwner
      analysis,
      agents
    );

    console.log('✅ Project structure created');
    console.log(`   - Project ID: ${result.project.id}`);
    console.log(`   - Database: ${result.project.databasePath}`);
    console.log(`   - Agents: ${result.agents.length} created`);
  } catch (error: any) {
    console.error(`❌ Failed to create project structure: ${error.message}`);
    console.error(error.stack);
    process.exit(1);
  }

  console.log('\n✅ Project initialized successfully!');
  console.log(`\n📁 Project directory: ${resolvedWorkspacePath}`);
  console.log(`💾 Database: ${path.join(resolvedWorkspacePath, '.opencode', 'database.db')}`);
  console.log(`🤖 Agents: ${agents.length} configured`);
}

// Parse command line arguments
const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('Usage: tsx scripts/init-project.ts <name> <github-repo> <workspace-path> [github-project-id]');
  console.error('Example: tsx scripts/init-project.ts numrh-platform morghim/numrh-platform /home/github/numrh-platform');
  process.exit(1);
}

const [name, githubRepo, workspacePath, githubProjectId] = args;

initProject(name, githubRepo, workspacePath, githubProjectId).catch((error) => {
  console.error('❌ Initialization failed:', error);
  process.exit(1);
});
