#!/usr/bin/env tsx
/**
 * Initialize morghim/numrh-development-platform project
 * and add features to backlog
 */

import { projectService } from '../../src/services/project.service.js';
import { githubProjectBacklogService } from '../../src/services/github-project-backlog.service.js';
import { githubCLI } from '../../src/services/github-cli.service.js';
import { analyzeCodebase } from '../../src/services/codebase-analysis.service.js';
import { setupAgents } from '../../src/services/agent-setup.service.js';
import path from 'path';
import { config } from '../../src/config/index.js';

const PROJECT_NAME = 'numrh-development-platform';
const GITHUB_REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

// Features and enhancements to add to backlog
const FEATURES = [
  {
    title: 'Enhanced Docker Compose Health Checks',
    description: 'Improve health check configurations for all services in docker-compose.yml to ensure better reliability and faster recovery from failures.',
    labels: ['enhancement', 'devops', 'docker']
  },
  {
    title: 'API Authentication Improvements',
    description: 'Enhance API authentication middleware with better error handling, token refresh, and session management.',
    labels: ['enhancement', 'security', 'api']
  },
  {
    title: 'Frontend Error Boundary Implementation',
    description: 'Add React error boundaries to catch and handle errors gracefully in the frontend application.',
    labels: ['enhancement', 'frontend', 'react']
  },
  {
    title: 'Database Migration System Enhancement',
    description: 'Improve database migration system with rollback capabilities, version tracking, and automated testing.',
    labels: ['enhancement', 'database', 'migrations']
  },
  {
    title: 'Temporal Workflow Monitoring Dashboard',
    description: 'Create a monitoring dashboard for Temporal workflows with metrics, logs, and performance analytics.',
    labels: ['enhancement', 'monitoring', 'temporal']
  },
  {
    title: 'Multi-Project Workspace Management',
    description: 'Enhance workspace management to support multiple projects with better isolation and resource management.',
    labels: ['enhancement', 'workspace', 'multi-project']
  },
  {
    title: 'Agent Performance Analytics',
    description: 'Add analytics and reporting for agent performance, task completion rates, and efficiency metrics.',
    labels: ['enhancement', 'analytics', 'agents']
  },
  {
    title: 'GitHub Webhook Event Filtering',
    description: 'Implement intelligent filtering for GitHub webhook events to reduce unnecessary processing and improve performance.',
    labels: ['enhancement', 'webhooks', 'github']
  },
  {
    title: 'Codebase Analysis Caching',
    description: 'Implement caching for codebase analysis results to improve performance for large repositories.',
    labels: ['enhancement', 'performance', 'caching']
  },
  {
    title: 'End-to-End Testing Framework',
    description: 'Set up comprehensive end-to-end testing framework with automated test execution and reporting.',
    labels: ['enhancement', 'testing', 'e2e']
  },
  {
    title: 'API Rate Limiting Improvements',
    description: 'Enhance API rate limiting with per-user limits, burst handling, and better error messages.',
    labels: ['enhancement', 'api', 'rate-limiting']
  },
  {
    title: 'Workspace Snapshot Management UI',
    description: 'Create UI for managing workspace snapshots with search, filtering, and cleanup capabilities.',
    labels: ['enhancement', 'ui', 'workspace']
  },
  {
    title: 'Real-time Task Status Updates',
    description: 'Implement WebSocket support for real-time task status updates in the frontend.',
    labels: ['enhancement', 'frontend', 'websocket']
  },
  {
    title: 'Agent Capability Auto-Detection',
    description: 'Enhance agent setup to automatically detect and configure capabilities based on project structure.',
    labels: ['enhancement', 'agents', 'auto-detection']
  },
  {
    title: 'Comprehensive Logging System',
    description: 'Implement structured logging with log levels, rotation, and centralized log aggregation.',
    labels: ['enhancement', 'logging', 'monitoring']
  }
];

async function initializeProject() {
  console.log('🚀 Initializing morghim/numrh-development-platform project...\n');

  try {
    // Step 1: Check if project already exists
    console.log('📋 Checking for existing project...');
    let project;
    try {
      project = await projectService.getProjectByWorkspace(WORKSPACE_PATH);
      if (project) {
        console.log(`✅ Project already exists: ${project.project.name}`);
      }
    } catch (error: any) {
      console.log('📦 Creating new project...');
      
      // Step 2: Analyze codebase if workspace exists
      let analysis: Awaited<ReturnType<typeof analyzeCodebase>>;
      let agents: Awaited<ReturnType<typeof setupAgents>> = [];
      
      try {
        const { promises: fs } = await import('fs');
        await fs.access(WORKSPACE_PATH);
        
        console.log('🔍 Analyzing codebase...');
        analysis = await analyzeCodebase(WORKSPACE_PATH);
        console.log(`✅ Codebase analyzed: ${analysis.primaryLanguage}`);
        
        console.log('🤖 Setting up agents...');
        agents = await setupAgents(WORKSPACE_PATH, analysis);
        console.log(`✅ ${agents.length} agents configured`);
      } catch (error: any) {
        console.log('⚠️  Workspace does not exist, creating with default analysis...');
        analysis = {
          primaryLanguage: 'typescript',
          languages: ['typescript', 'javascript'],
          packageManager: 'npm' as const,
          totalFiles: 0,
          structure: [],
          filePatterns: {
            backend: [],
            frontend: [],
            tests: [],
            config: [],
          },
          dependencies: {
            backend: [],
            frontend: [],
          },
          suggestions: {
            agents: [],
            fileMappings: {},
          },
        };
      }

      // Step 3: Get GitHub Project ID
      console.log('🔗 Fetching GitHub Projects...');
      let githubProjectId: string | null = null;
      try {
        const projects = await githubCLI.listProjects('morghim');
        if (projects.length > 0) {
          // Use first project or find one matching the repo
          const matchingProject = projects.find((p: any) => 
            p.title.toLowerCase().includes('numrh') || 
            p.title.toLowerCase().includes('development')
          );
          githubProjectId = matchingProject ? matchingProject.id : projects[0].id;
          console.log(`✅ Found GitHub Project: ${githubProjectId}`);
        }
      } catch (error: any) {
        console.warn(`⚠️  Could not fetch GitHub Projects: ${error.message}`);
      }

      // Step 4: Create project
      project = await projectService.createProject(
        PROJECT_NAME,
        GITHUB_REPO,
        WORKSPACE_PATH,
        githubProjectId,
        null, // githubProjectNumber
        GITHUB_REPO.split('/')[0] ?? null, // githubProjectOwner
        analysis,
        agents,
        {
          description: 'AI Development Platform - Main repository for numrh development platform',
          initialized: new Date().toISOString(),
        }
      );
      
      if (project) {
        console.log(`✅ Project created: ${project.project.id}`);
      }
    }

    // Step 5: Add features to backlog
    console.log('\n📝 Adding features to backlog...');
    
    if (!project || !project.project.githubProjectId) {
      console.warn('⚠️  No GitHub Project ID found. Skipping backlog addition.');
      console.log('   To add features later, run: npm run cli backlog add');
      return;
    }

    const projectId = project.project.githubProjectId;
    let successCount = 0;
    let errorCount = 0;

    const projectOwner = GITHUB_REPO.split('/')[0];
    const projectNumber = Number(projectId);
    for (const feature of FEATURES) {
      try {
        console.log(`\n📌 Adding: ${feature.title}`);
        const result = await githubProjectBacklogService.createIssueAndAddToBacklog({
          projectNumber,
          projectOwner,
          repo: GITHUB_REPO,
          issueNumber: 0, // Auto-assign
          title: feature.title,
          body: feature.description,
          labels: feature.labels,
        });
        
        console.log(`   ✅ Issue #${result.issueNumber} created and added to backlog`);
        successCount++;
      } catch (error: any) {
        console.error(`   ❌ Failed: ${error.message}`);
        errorCount++;
      }
    }

    console.log(`\n✅ Backlog update complete!`);
    console.log(`   Success: ${successCount}/${FEATURES.length}`);
    if (errorCount > 0) {
      console.log(`   Errors: ${errorCount}`);
    }

    if (project) {
      console.log(`\n📊 Project Summary:`);
      console.log(`   Name: ${project.project.name}`);
      console.log(`   GitHub Repo: ${project.project.githubRepo}`);
      console.log(`   Workspace: ${project.project.workspacePath}`);
      console.log(`   Agents: ${project.agents.length}`);
      console.log(`   GitHub Project ID: ${project.project.githubProjectId || 'Not set'}`);
    }

  } catch (error: any) {
    console.error('❌ Initialization failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run initialization
initializeProject().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
