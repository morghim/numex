#!/usr/bin/env node
/**
 * Process Backlog Loop
 * 
 * Continuously processes backlog items, creates tasks, and triggers workflows.
 * Runs in a loop until all backlog items have PRs.
 * 
 * Best Practices:
 * - Uses proper error handling and logging
 * - Implements rate limiting to avoid API throttling
 * - Validates inputs before processing
 * - Uses environment variables for configuration
 * - Follows clean code principles with clear function names
 */

import { execSync } from 'child_process';
import { createTemporalClient } from '../dist/src/temporal/client.js';
import { createProjectDatabase } from '../dist/src/database/db.js';
import { TaskRepository } from '../dist/src/database/repositories/task.repository.js';
import { ProjectRepository } from '../dist/src/database/repositories/project.repository.js';

// Configuration - uses environment variables with sensible defaults
const REPO = process.env.GITHUB_REPO || 'morghim/numrh-development-platform';
const WORKSPACE_PATH = process.env.WORKSPACE_PATH || '/workspaces/numrh-development-platform';
const MAX_ITERATIONS = parseInt(process.env.MAX_ITERATIONS || '10', 10);
const ITERATION_DELAY_MS = parseInt(process.env.ITERATION_DELAY_MS || '60000', 10);
const WORKFLOW_DELAY_MS = parseInt(process.env.WORKFLOW_DELAY_MS || '5000', 10);

/**
 * Main processing loop
 * 
 * Best Practice: Separates concerns with clear function boundaries
 * and proper error handling at each step.
 */
async function processBacklogLoop() {
  console.log('🚀 Starting Backlog Processing Loop...\n');
  console.log(`📋 Configuration:`);
  console.log(`   Repository: ${REPO}`);
  console.log(`   Workspace: ${WORKSPACE_PATH}`);
  console.log(`   Max Iterations: ${MAX_ITERATIONS}`);
  console.log(`   Iteration Delay: ${ITERATION_DELAY_MS}ms`);
  console.log(`   Workflow Delay: ${WORKFLOW_DELAY_MS}ms\n`);

  // Configure git with proper error handling
  try {
    execSync(`git config --global user.email "numrh-saas@users.noreply.github.com"`, { stdio: 'pipe' });
    execSync(`git config --global user.name "Numrh Platform"`, { stdio: 'pipe' });
  } catch (error) {
    console.warn('⚠️  Could not configure git (may already be configured)');
  }

  // Ensure workspace directory exists with proper permissions
  await ensureWorkspaceDirectory(WORKSPACE_PATH);

  let iteration = 0;

  while (iteration < MAX_ITERATIONS) {
    iteration++;
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🔄 Iteration ${iteration}/${MAX_ITERATIONS}`);
    console.log(`${'='.repeat(60)}\n`);

    try {
      // Initialize database
      const dbManager = createProjectDatabase(WORKSPACE_PATH);
      await dbManager.initialize();
      
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);
      
      // Get or create project
      let project = projectRepo.getAll().find(p => p.githubRepo === REPO);
      if (!project) {
        const projectId = `project-${Date.now()}`;
        project = projectRepo.create({
          id: projectId,
          name: 'numrh-development-platform',
          githubRepo: REPO,
          githubProjectId: null,
          workspacePath: WORKSPACE_PATH,
          databasePath: `${WORKSPACE_PATH}/.opencode/database.db`,
          snapshotsDir: `${WORKSPACE_PATH}/.opencode/snapshots`,
          sessionsFile: `${WORKSPACE_PATH}/.opencode/sessions.json`,
          analysis: JSON.stringify({}),
          config: JSON.stringify({}),
        });
      }

      // Connect to Temporal
      const client = await createTemporalClient();

      // Get all open issues
      const issues = JSON.parse(
        execSync(`gh issue list --repo ${REPO} --state open --limit 50 --json number,title,body`, { encoding: 'utf-8' })
      );

      console.log(`📋 Found ${issues.length} open issues`);

      // Get existing PRs
      const existingPRs = JSON.parse(
        execSync(`gh pr list --repo ${REPO} --json number,title,headRefName`, { encoding: 'utf-8' })
      );
      const prIssueNumbers = new Set();
      for (const pr of existingPRs) {
        // Try to extract issue number from PR title or body
        const prDetails = JSON.parse(
          execSync(`gh pr view ${pr.number} --repo ${REPO} --json body,title`, { encoding: 'utf-8' })
        );
        const body = (prDetails.body || '').toLowerCase();
        const title = (prDetails.title || '').toLowerCase();
        const issueMatch = body.match(/closes\s+#(\d+)|issue\s+#(\d+)/i);
        if (issueMatch) {
          prIssueNumbers.add(parseInt(issueMatch[1] || issueMatch[2]));
        }
      }

      console.log(`✅ Found ${prIssueNumbers.size} issues with existing PRs\n`);

      let tasksCreated = 0;
      let workflowsStarted = 0;
      let skipped = 0;

      // Process each issue
      for (const issue of issues) {
        try {
          // Skip if PR already exists
          if (prIssueNumbers.has(issue.number)) {
            console.log(`⏭️  Skipping #${issue.number} - PR exists`);
            skipped++;
            continue;
          }

          // Check if task exists
          const existingTasks = taskRepo.getByProject(project.id);
          const existingTask = existingTasks.find(t => t.githubIssueNumber === issue.number);
          
          if (existingTask && existingTask.state === 'DONE') {
            console.log(`⏭️  Skipping #${issue.number} - Task already done`);
            skipped++;
            continue;
          }

          console.log(`\n📌 Processing: ${issue.title} (#${issue.number})`);

          // Create or update task
          let task;
          if (existingTask) {
            task = existingTask;
            console.log(`   ✅ Task exists: ${task.id}`);
          } else {
            const taskId = `backlog-${issue.number}-${Date.now()}`;
            task = taskRepo.create({
              id: taskId,
              projectId: project.id,
              githubIssueNumber: issue.number,
              title: issue.title,
              description: issue.body || '',
              state: 'READY',
              priority: 'MEDIUM',
            });
            console.log(`   ✅ Task created: ${task.id}`);
            tasksCreated++;
          }

          // Determine agent type
          const agentType = determineAgentType(issue.title, issue.body || '');
          console.log(`   🤖 Agent: ${agentType}`);

          // Create implementation prompt
          const prompt = `Implement the following feature:

**Title:** ${issue.title}
**Description:** ${issue.body || ''}

Please:
1. Understand the requirements completely
2. Implement the feature in the codebase
3. Test the implementation
4. Ensure code quality
5. Update documentation if needed
6. Create a pull request for the changes

Return a detailed summary of all changes made.`;

          // Start agent coordination workflow
          const workflowId = `backlog-${issue.number}-${Date.now()}`;
          
          const { agentCoordinationWorkflow } = await import('../dist/src/temporal/workflows/agent-coordination.workflow.js');
          
          const handle = await client.workflow.start(agentCoordinationWorkflow, {
            taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
            workflowId,
            args: [{
              workspacePath: WORKSPACE_PATH,
              taskId: task.id,
              prompt: prompt,
              triggerCommand: '/implement', // Force PR creation
              agentActivityTimeoutMs: 20 * 60 * 1000, // 20 minutes
              agentProcessTimeoutMs: 20 * 60 * 1000,
            }],
          });

          console.log(`   ✅ Started workflow: ${workflowId}`);
          console.log(`   📊 Monitor: http://localhost:8080/workflows/${workflowId}`);

          // Update task state
          taskRepo.update(task.id, { state: 'IN_PROGRESS' });

          workflowsStarted++;

          // Rate limiting to avoid overwhelming the system
          await sleep(WORKFLOW_DELAY_MS);

        } catch (error) {
          console.error(`   ❌ Error: ${error.message}`);
        }
      }

      await client.connection.close();

      console.log(`\n✅ Iteration ${iteration} complete!`);
      console.log(`   Tasks Created: ${tasksCreated}`);
      console.log(`   Workflows Started: ${workflowsStarted}`);
      console.log(`   Skipped: ${skipped}`);

      // Check if all issues have PRs
      const remainingIssues = issues.filter(i => !prIssueNumbers.has(i.number));
      if (remainingIssues.length === 0) {
        console.log(`\n🎉 All backlog items have PRs!`);
        break;
      }

      console.log(`\n⏳ Waiting ${ITERATION_DELAY_MS / 1000} seconds before next iteration...`);
      await sleep(ITERATION_DELAY_MS);

    } catch (error) {
      console.error(`❌ Error in iteration ${iteration}:`, error.message);
      console.error(`   Stack:`, error.stack);
      // Wait before retrying to avoid rapid error loops
      await sleep(30000);
    }
  }

  console.log(`\n✅ Loop complete after ${iteration} iterations`);
}

/**
 * Ensure workspace directory exists with proper permissions
 * 
 * Best Practice: Separated into its own function for reusability
 * and testability.
 */
async function ensureWorkspaceDirectory(workspacePath) {
  try {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    
    // Ensure workspace directory exists
    await fs.mkdir(workspacePath, { recursive: true, mode: 0o755 });
    
    // Ensure .opencode directory exists
    const opencodeDir = path.join(workspacePath, '.opencode');
    await fs.mkdir(opencodeDir, { recursive: true, mode: 0o755 });
    
    console.log(`✅ Workspace directory ready: ${workspacePath}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️  Could not ensure workspace directory: ${errorMessage}`);
    // Continue anyway - may have permission issues but will fail later with clearer error
  }
}

/**
 * Sleep utility function
 * 
 * Best Practice: Simple utility function for readability
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function determineAgentType(title, body) {
  const text = `${title} ${body}`.toLowerCase();
  
  if (text.includes('docker') || text.includes('compose') || text.includes('health') || text.includes('infrastructure')) {
    return 'devops';
  }
  if (text.includes('api') || text.includes('authentication') || text.includes('rate limit') || text.includes('backend')) {
    return 'backend';
  }
  if (text.includes('frontend') || text.includes('react') || text.includes('ui') || text.includes('error boundary')) {
    return 'frontend';
  }
  if (text.includes('database') || text.includes('migration')) {
    return 'backend';
  }
  if (text.includes('test') || text.includes('e2e') || text.includes('testing')) {
    return 'qa';
  }
  if (text.includes('monitoring') || text.includes('dashboard') || text.includes('analytics') || text.includes('logging')) {
    return 'devops';
  }
  if (text.includes('workspace') || text.includes('snapshot')) {
    return 'backend';
  }
  if (text.includes('agent') || text.includes('capability')) {
    return 'backend';
  }
  if (text.includes('websocket') || text.includes('real-time')) {
    return 'frontend';
  }
  if (text.includes('webhook') || text.includes('filter')) {
    return 'backend';
  }
  if (text.includes('cache') || text.includes('caching')) {
    return 'backend';
  }
  
  return 'generic';
}

// Run
processBacklogLoop().catch(console.error);
