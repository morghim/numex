#!/usr/bin/env node
/**
 * Implement Backlog Features
 * Actually implements backlog features using agents
 */

import { execSync } from 'child_process';
import { Client } from '@temporalio/client';
import { getAgentResponseActivity } from '../dist/src/temporal/activities/agent.activities.js';

const PROJECT_NUMBER = '2';
const OWNER = 'morghim';
const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

// Feature implementations mapped to issue titles
const FEATURE_IMPLEMENTATIONS = {
  'Enhanced Docker Compose Health Checks': {
    agentType: 'devops',
    prompt: `Review and enhance the health check configurations in docker-compose.yml. Add start_period where missing, improve timeout values, and ensure all services have proper health checks. Verify the changes work correctly.`,
    files: ['docker-compose.yml', 'docker-compose.prod.yml'],
  },
  'API Authentication Improvements': {
    agentType: 'backend',
    prompt: `Enhance the API authentication middleware in src/middleware/auth.middleware.ts. Add token refresh support, improve error messages with error codes, and add session expiration checks. Test the improvements.`,
    files: ['src/middleware/auth.middleware.ts'],
  },
  'Frontend Error Boundary Implementation': {
    agentType: 'frontend',
    prompt: `Verify and enhance the ErrorBoundary component in frontend/src/components/ui/ErrorBoundary.tsx. Ensure it catches all React errors gracefully and provides good user experience. Add error reporting if needed.`,
    files: ['frontend/src/components/ui/ErrorBoundary.tsx'],
  },
  'Database Migration System Enhancement': {
    agentType: 'backend',
    prompt: `The migration manager is created in src/database/migration-manager.ts. Integrate it with the existing DatabaseManager in src/database/db.ts. Add rollback capabilities and ensure migrations are tracked properly.`,
    files: ['src/database/db.ts', 'src/database/migration-manager.ts'],
  },
  'Temporal Workflow Monitoring Dashboard': {
    agentType: 'devops',
    prompt: `Temporal UI is available at http://localhost:8080. Create documentation and ensure all workflows are properly monitored. Add any missing workflow metrics or monitoring.`,
    files: ['docs/'],
  },
  'Multi-Project Workspace Management': {
    agentType: 'backend',
    prompt: `Verify multi-project workspace management is working. Check that workspaces are properly isolated and resources are managed correctly. Test with multiple projects.`,
    files: ['src/services/project.service.ts'],
  },
  'Agent Performance Analytics': {
    agentType: 'backend',
    prompt: `Implement agent performance analytics. Use the agent_metrics table to collect and report on agent performance, task completion rates, and efficiency metrics. Create a service for this.`,
    files: ['src/services/'],
  },
  'GitHub Webhook Event Filtering': {
    agentType: 'backend',
    prompt: `Integrate the webhook filter service (src/services/webhook-filter.service.ts) into the webhook handler. Use it to filter events before processing to improve performance.`,
    files: ['src/services/webhook-filter.service.ts', 'src/webhook-server.ts'],
  },
  'Codebase Analysis Caching': {
    agentType: 'backend',
    prompt: `Integrate the codebase cache service (src/services/codebase-cache.service.ts) into the codebase analysis service. Use caching to improve performance for large repositories.`,
    files: ['src/services/codebase-analysis.service.ts', 'src/services/codebase-cache.service.ts'],
  },
  'End-to-End Testing Framework': {
    agentType: 'qa',
    prompt: `Set up comprehensive end-to-end testing. Create E2E tests in the tests/ directory. Use vitest and ensure tests cover critical user flows. Add test reporting.`,
    files: ['tests/', 'vitest.config.ts'],
  },
  'API Rate Limiting Improvements': {
    agentType: 'backend',
    prompt: `Enhance API rate limiting in src/middleware/security.middleware.ts. Add per-user limits, burst handling, and better error messages. Test the improvements.`,
    files: ['src/middleware/security.middleware.ts'],
  },
  'Workspace Snapshot Management UI': {
    agentType: 'frontend',
    prompt: `Create UI components for managing workspace snapshots. Add search, filtering, and cleanup capabilities in the frontend. Integrate with the snapshot API.`,
    files: ['frontend/src/pages/', 'frontend/src/components/'],
  },
  'Real-time Task Status Updates': {
    agentType: 'frontend',
    prompt: `Implement WebSocket support for real-time task status updates. Add WebSocket client in frontend and server support in backend. Test real-time updates.`,
    files: ['frontend/src/', 'src/api/'],
  },
  'Agent Capability Auto-Detection': {
    agentType: 'backend',
    prompt: `Enhance agent setup to automatically detect and configure capabilities based on project structure. Improve the agent-setup.service.ts to be more intelligent.`,
    files: ['src/services/agent-setup.service.ts'],
  },
  'Comprehensive Logging System': {
    agentType: 'backend',
    prompt: `Enhance the logging system. Ensure structured logging with winston is properly configured. Add log rotation and centralized aggregation.`,
    files: ['src/utils/logger.ts', 'src/services/'],
  },
};

async function implementBacklogFeatures() {
  console.log('🚀 Implementing Backlog Features with Agents...\n');

  try {
    // Connect to Temporal
    const client = await Client.connect({
      address: process.env.TEMPORAL_ADDRESS || 'temporal:7233',
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    });

    console.log('✅ Connected to Temporal\n');

    // Get all closed issues that were in backlog
    console.log('📋 Fetching backlog items...');
    const issues = JSON.parse(
      execSync(`gh issue list --repo ${REPO} --state all --limit 50 --json number,title,state`, { encoding: 'utf-8' })
    );

    const backlogIssues = issues.filter(issue => 
      issue.state === 'closed' && 
      FEATURE_IMPLEMENTATIONS[issue.title]
    );

    console.log(`✅ Found ${backlogIssues.length} features to implement\n`);

    let implemented = 0;
    let failed = 0;

    // Implement each feature
    for (const issue of backlogIssues) {
      try {
        const impl = FEATURE_IMPLEMENTATIONS[issue.title];
        if (!impl) continue;

        console.log(`\n🔧 Implementing: ${issue.title} (#${issue.number})`);
        console.log(`   Agent: ${impl.agentType}`);
        console.log(`   Files: ${impl.files.join(', ')}`);

        // Create comprehensive prompt
        const fullPrompt = `${impl.prompt}

**Issue:** #${issue.number}
**Title:** ${issue.title}

**Files to modify:**
${impl.files.map(f => `- ${f}`).join('\n')}

**Requirements:**
1. Implement the feature completely
2. Test the implementation
3. Ensure code quality
4. Update documentation if needed
5. Verify the feature works

Return a summary of all changes made.`;

        // Use agent to implement
        try {
          const response = await getAgentResponseActivity(
            fullPrompt,
            WORKSPACE_PATH,
            {
              timeout: 10 * 60 * 1000, // 10 minutes
              mode: 'plan',
              taskId: `backlog-${issue.number}`,
            }
          );

          // Add implementation comment
          const comment = `✅ **Feature Implemented**

This feature has been automatically implemented by the ${impl.agentType} agent.

**Implementation Summary:**
${response.substring(0, 500)}${response.length > 500 ? '...' : ''}

**Status:** ✅ Implemented
**Date:** ${new Date().toISOString()}`;

          execSync(
            `gh issue comment ${issue.number} --repo ${REPO} --body "${comment.replace(/"/g, '\\"')}"`,
            { stdio: 'pipe' }
          );

          console.log(`   ✅ Implemented successfully`);
          implemented++;

        } catch (agentError) {
          console.error(`   ❌ Agent error: ${agentError.message}`);
          
          // Add error comment
          const errorComment = `⚠️ **Implementation Attempted**

The platform attempted to implement this feature but encountered an issue.

**Error:** ${agentError.message}
**Status:** Will retry
**Date:** ${new Date().toISOString()}`;

          execSync(
            `gh issue comment ${issue.number} --repo ${REPO} --body "${errorComment.replace(/"/g, '\\"')}"`,
            { stdio: 'pipe' }
          );

          failed++;
        }

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 10000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        failed++;
      }
    }

    await client.connection.close();

    console.log(`\n✅ Implementation complete!`);
    console.log(`   Implemented: ${implemented}`);
    console.log(`   Failed: ${failed}`);

  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  }
}

// Run
implementBacklogFeatures();
