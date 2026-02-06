#!/usr/bin/env node
/**
 * Add features to GitHub Project backlog
 * Run inside API container: docker compose exec api node /app/scripts/add-backlog-features.js
 */

import { execSync } from 'child_process';

const PROJECT_NUMBER = '2'; // numrh ai development platform
const REPO = 'morghim/numrh-development-platform';

const FEATURES = [
  {
    title: 'Enhanced Docker Compose Health Checks',
    body: 'Improve health check configurations for all services in docker-compose.yml to ensure better reliability and faster recovery from failures.',
    labels: 'enhancement,devops,docker'
  },
  {
    title: 'API Authentication Improvements',
    body: 'Enhance API authentication middleware with better error handling, token refresh, and session management.',
    labels: 'enhancement,security,api'
  },
  {
    title: 'Frontend Error Boundary Implementation',
    body: 'Add React error boundaries to catch and handle errors gracefully in the frontend application.',
    labels: 'enhancement,frontend,react'
  },
  {
    title: 'Database Migration System Enhancement',
    body: 'Improve database migration system with rollback capabilities, version tracking, and automated testing.',
    labels: 'enhancement,database,migrations'
  },
  {
    title: 'Temporal Workflow Monitoring Dashboard',
    body: 'Create a monitoring dashboard for Temporal workflows with metrics, logs, and performance analytics.',
    labels: 'enhancement,monitoring,temporal'
  },
  {
    title: 'Multi-Project Workspace Management',
    body: 'Enhance workspace management to support multiple projects with better isolation and resource management.',
    labels: 'enhancement,workspace,multi-project'
  },
  {
    title: 'Agent Performance Analytics',
    body: 'Add analytics and reporting for agent performance, task completion rates, and efficiency metrics.',
    labels: 'enhancement,analytics,agents'
  },
  {
    title: 'GitHub Webhook Event Filtering',
    body: 'Implement intelligent filtering for GitHub webhook events to reduce unnecessary processing and improve performance.',
    labels: 'enhancement,webhooks,github'
  },
  {
    title: 'Codebase Analysis Caching',
    body: 'Implement caching for codebase analysis results to improve performance for large repositories.',
    labels: 'enhancement,performance,caching'
  },
  {
    title: 'End-to-End Testing Framework',
    body: 'Set up comprehensive end-to-end testing framework with automated test execution and reporting.',
    labels: 'enhancement,testing,e2e'
  },
  {
    title: 'API Rate Limiting Improvements',
    body: 'Enhance API rate limiting with per-user limits, burst handling, and better error messages.',
    labels: 'enhancement,api,rate-limiting'
  },
  {
    title: 'Workspace Snapshot Management UI',
    body: 'Create UI for managing workspace snapshots with search, filtering, and cleanup capabilities.',
    labels: 'enhancement,ui,workspace'
  },
  {
    title: 'Real-time Task Status Updates',
    body: 'Implement WebSocket support for real-time task status updates in the frontend.',
    labels: 'enhancement,frontend,websocket'
  },
  {
    title: 'Agent Capability Auto-Detection',
    body: 'Enhance agent setup to automatically detect and configure capabilities based on project structure.',
    labels: 'enhancement,agents,auto-detection'
  },
  {
    title: 'Comprehensive Logging System',
    body: 'Implement structured logging with log levels, rotation, and centralized log aggregation.',
    labels: 'enhancement,logging,monitoring'
  }
];

function escapeShell(str) {
  return str.replace(/'/g, "'\\''").replace(/\n/g, ' ');
}

async function addFeatureToBacklog(feature) {
  try {
    console.log(`\n📌 Adding: ${feature.title}`);
    
    // Create issue (without labels for now, can add later)
    const createCmd = `gh issue create --repo ${REPO} --title "${escapeShell(feature.title)}" --body "${escapeShell(feature.body)}"`;
    const output = execSync(createCmd, { encoding: 'utf-8', stdio: 'pipe' });
    
    // Extract issue number
    const match = output.match(/issues\/(\d+)/);
    if (!match) {
      console.log(`   ⚠️  Could not extract issue number from: ${output}`);
      return false;
    }
    
    const issueNum = match[1];
    console.log(`   ✅ Issue #${issueNum} created`);
    
    // Add to project
    try {
      execSync(`gh project item-add ${PROJECT_NUMBER} --owner morghim --url https://github.com/${REPO}/issues/${issueNum}`, { stdio: 'pipe' });
      console.log(`   ✅ Added to project`);
      
      // Try to set to backlog status
      try {
        // Get item ID
        const itemsOutput = execSync(`gh project item-list ${PROJECT_NUMBER} --owner morghim --format json`, { encoding: 'utf-8', stdio: 'pipe' });
        const items = JSON.parse(itemsOutput);
        const item = items.find(i => i.content && i.content.number === parseInt(issueNum));
        
        if (item) {
          // Get status field
          const projectOutput = execSync(`gh project view ${PROJECT_NUMBER} --owner morghim --format json`, { encoding: 'utf-8', stdio: 'pipe' });
          const project = JSON.parse(projectOutput);
          const statusField = project.fields.find(f => f.name === 'Status');
          
          if (statusField) {
            const backlogOption = statusField.options.find(o => 
              o.name.toLowerCase() === 'backlog' || o.name.toLowerCase() === 'todo'
            );
            
            if (backlogOption) {
              execSync(`gh project item-edit ${PROJECT_NUMBER} --owner morghim --id ${item.id} --field-id ${statusField.id} --single-select-option-id ${backlogOption.id}`, { stdio: 'pipe' });
              console.log(`   ✅ Set to backlog status`);
            }
          }
        }
      } catch (err) {
        // Status update is optional
        console.log(`   ⚠️  Could not set status (this is okay)`);
      }
      
      return true;
    } catch (err) {
      console.log(`   ⚠️  Could not add to project: ${err.message}`);
      return false;
    }
  } catch (error) {
    console.error(`   ❌ Error: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log('🚀 Adding features to backlog...\n');
  console.log(`📋 Project: ${PROJECT_NUMBER}`);
  console.log(`📦 Repo: ${REPO}\n`);
  
  let success = 0;
  let errors = 0;
  
  for (const feature of FEATURES) {
    const result = await addFeatureToBacklog(feature);
    if (result) {
      success++;
    } else {
      errors++;
    }
    
    // Rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log(`\n✅ Complete!`);
  console.log(`   Success: ${success}/${FEATURES.length}`);
  if (errors > 0) {
    console.log(`   Errors: ${errors}`);
  }
}

main().catch(console.error);
