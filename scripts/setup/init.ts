#!/usr/bin/env tsx
/**
 * Project Initialization Script
 * Interactive setup for new projects
 */

import inquirer from 'inquirer';
import { execSync } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { analyzeCodebase } from '../../src/services/codebase-analysis.service';
import { setupAgents } from '../../src/services/agent-setup.service';
import { githubCLI } from '../../src/services/github-cli.service';
import { projectService } from '../../src/services/project.service';
import { config } from '../../src/config/index.js';

interface ProjectConfig {
  name: string;
  githubRepo: string;
  workspacePath: string;
  cloneRepo: boolean;
  githubProjectId?: string;
}

async function init() {
  console.log('🚀 OpenCode GitHub Bridge - Project Initialization\n');
  console.log('This script will help you set up a new project.\n');

  // Check if gh CLI is installed
  try {
    execSync('gh --version', { stdio: 'ignore' });
  } catch {
    console.error('❌ GitHub CLI (gh) is not installed.');
    console.error('   Please install it: https://cli.github.com/');
    process.exit(1);
  }

  // Check if gh is authenticated
  const isAuthenticated = await githubCLI.checkAuth();
  if (!isAuthenticated) {
    console.error('❌ GitHub CLI is not authenticated.');
    console.error('   Please run: gh auth login');
    process.exit(1);
  }

  // Step 1: Get project details
  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Project name:',
      validate: (input: string) => {
        if (!input || input.trim().length === 0) {
          return 'Project name is required';
        }
        if (!/^[a-zA-Z0-9_-]+$/.test(input)) {
          return 'Project name can only contain letters, numbers, underscores, and hyphens';
        }
        return true;
      },
    },
    {
      type: 'input',
      name: 'githubRepo',
      message: 'GitHub repository (owner/repo):',
      validate: (input: string) => {
        if (!input || !input.match(/^[\w.-]+\/[\w.-]+$/)) {
          return 'Invalid format. Use: owner/repo';
        }
        return true;
      },
    },
    {
      type: 'input',
      name: 'workspacePath',
      message: 'Workspace path (where to clone/store):',
      default: (answers: any) => {
        // Use WORKSPACES_DIR from config if available, otherwise default to ./workspaces
        const workspacesDir = config.workspacesDir || './workspaces';
        return path.join(workspacesDir, answers.name);
      },
      validate: async (input: string) => {
        if (!input || input.trim().length === 0) {
          return 'Workspace path is required';
        }
        return true;
      },
    },
    {
      type: 'confirm',
      name: 'cloneRepo',
      message: 'Clone repository?',
      default: true,
    },
  ]) as ProjectConfig;

  const { name, githubRepo, workspacePath, cloneRepo } = answers;
  const resolvedWorkspacePath = path.resolve(workspacePath);

  // Step 2: Clone repository if needed
  if (cloneRepo) {
    console.log(`\n📥 Cloning ${githubRepo}...`);
    try {
      await githubCLI.cloneRepo(githubRepo, resolvedWorkspacePath);
      console.log('✅ Repository cloned');
    } catch (error: any) {
      console.error(`❌ Failed to clone repository: ${error.message}`);
      process.exit(1);
    }
  } else {
    // Verify workspace exists
    try {
      await fs.access(resolvedWorkspacePath);
      console.log('✅ Workspace path exists');
    } catch {
      console.error('❌ Workspace path does not exist');
      process.exit(1);
    }
  }

  // Step 3: Analyze codebase
  console.log('\n🔍 Analyzing codebase...');
  let analysis;
  try {
    analysis = await analyzeCodebase(resolvedWorkspacePath);
    console.log('✅ Codebase analyzed');
    console.log(`   - Language: ${analysis.primaryLanguage}`);
    console.log(`   - Framework: ${analysis.framework || 'Unknown'}`);
    console.log(`   - Package Manager: ${analysis.packageManager}`);
    console.log(`   - Total Files: ${analysis.totalFiles}`);
    console.log(`   - Structure: ${analysis.structure.slice(0, 5).join(', ')}${analysis.structure.length > 5 ? '...' : ''}`);
  } catch (error: any) {
    console.error(`❌ Failed to analyze codebase: ${error.message}`);
    process.exit(1);
  }

  // Step 4: Setup agents based on analysis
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
    process.exit(1);
  }

  // Step 5: Get GitHub Project ID, Number, and Owner
  let projectId: string | undefined;
  let projectNumber: number | undefined;
  let projectOwner: string | undefined;
  const { useGitHubProject } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'useGitHubProject',
      message: 'Connect to GitHub Project?',
      default: true,
    },
  ]);

  if (useGitHubProject) {
    try {
      const owner = githubRepo.split('/')[0];
      console.log(`\n📋 Fetching GitHub Projects for ${owner}...`);
      const projects = await githubCLI.listProjects(owner);

      if (projects.length === 0) {
        console.log('⚠️  No projects found. You can set it later.');
      } else {
        const { selectedProject } = await inquirer.prompt([
          {
            type: 'list',
            name: 'selectedProject',
            message: 'Select GitHub Project:',
            choices: projects.map((p: any) => ({
              name: `${p.title} (${p.number})`,
              value: JSON.stringify({
                id: p.id,
                number: p.number,
                owner: p.owner.login,
              }),
            })),
          },
        ]);
        
        const projectData = JSON.parse(selectedProject);
        projectId = projectData.id;
        projectNumber = projectData.number;
        projectOwner = projectData.owner;
        
        console.log('✅ GitHub Project selected');
        console.log(`   Project Number: ${projectNumber}`);
        console.log(`   Project Owner: ${projectOwner}`);
      }
    } catch (error: any) {
      console.warn(`⚠️  Could not fetch projects: ${error.message}`);
      console.warn('   You can set it later using: opencode-bridge project update');
    }
  }

  // Step 6: Create project structure
  console.log('\n💾 Creating project structure...');
  try {
        const result = await projectService.createProject(
          name,
          githubRepo,
          resolvedWorkspacePath,
          projectId || null,
          projectNumber || null,
          projectOwner || null,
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

  // Success message
  console.log('\n✅ Project initialized successfully!');
  console.log(`\n📁 Project directory: ${resolvedWorkspacePath}`);
  console.log(`💾 Database: ${path.join(resolvedWorkspacePath, '.opencode', 'database.db')}`);
  console.log(`🤖 Agents: ${agents.length} configured`);
  console.log(`\n🚀 Next steps:`);
  console.log(`   1. Review agent configurations`);
  console.log(`   2. Start Temporal worker: npm run worker`);
  console.log(`   3. Setup GitHub sync (when CLI is ready)`);
  console.log(`\n📖 For more information, see: README.md`);
}

// Run init
init().catch((error) => {
  console.error('❌ Initialization failed:', error);
  process.exit(1);
});
