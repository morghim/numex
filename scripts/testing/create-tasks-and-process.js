#!/usr/bin/env node
/**
 * Create Tasks and Process Backlog
 * Creates tasks for each issue and triggers agent workflows
 */

import { execSync } from 'child_process';
import { createTemporalClient } from '../dist/src/temporal/client.js';
import { createProjectDatabase } from '../dist/src/database/db.js';
import { TaskRepository } from '../dist/src/database/repositories/task.repository.js';
import { ProjectRepository } from '../dist/src/database/repositories/project.repository.js';

const REPO = 'morghim/numrh-development-platform';
const WORKSPACE_PATH = '/app/workspaces/numrh-development-platform';

async function createTasksAndProcess() {
  console.log('🚀 Creating Tasks and Processing Backlog...\n');

  // Configure git
  execSync(`git config --global user.email "numrh-saas@users.noreply.github.com"`, { stdio: 'pipe' });
  execSync(`git config --global user.name "Numrh Platform"`, { stdio: 'pipe' });

  try {
    // Ensure workspace and project exist
    execSync(`mkdir -p ${WORKSPACE_PATH}`, { stdio: 'pipe' });
    
    // Initialize project database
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
      console.log('✅ Project created');
    } else {
      console.log('✅ Project exists');
    }

    // Connect to Temporal
    const client = await createTemporalClient();

    console.log('✅ Connected to Temporal\n');

    // Get all open issues
    console.log('📋 Fetching open issues...');
    const issues = JSON.parse(
      execSync(`gh issue list --repo ${REPO} --state open --limit 50 --json number,title,body`, { encoding: 'utf-8' })
    );

    console.log(`✅ Found ${issues.length} open issues\n`);

    let tasksCreated = 0;
    let workflowsStarted = 0;
    let skipped = 0;

    // Create task and start workflow for each issue
    for (const issue of issues) {
      try {
        console.log(`\n📌 Processing: ${issue.title} (#${issue.number})`);

        // Check if task already exists
        const existingTasks = taskRepo.getByProject(project.id);
        const existingTask = existingTasks.find(t => t.githubIssueNumber === issue.number);
        
        if (existingTask) {
          console.log(`   ⏭️  Task already exists: ${existingTask.id}`);
          skipped++;
          continue;
        }

        // Determine agent type
        const agentType = determineAgentType(issue.title, issue.body || '');
        console.log(`   🤖 Agent: ${agentType}`);

        // Create task
        const taskId = `backlog-${issue.number}-${Date.now()}`;
        const task = taskRepo.create({
          id: taskId,
          projectId: project.id,
          githubIssueNumber: issue.number,
          title: issue.title,
          description: issue.body || '',
          state: 'READY',
          priority: 'MEDIUM',
        });

        console.log(`   ✅ Task created: ${task.id}`);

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

        tasksCreated++;
        workflowsStarted++;

        // Update task state
        taskRepo.update(task.id, { state: 'IN_PROGRESS' });

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 10000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        console.error(error.stack);
      }
    }

    await client.connection.close();

    console.log(`\n✅ Processing complete!`);
    console.log(`   Tasks Created: ${tasksCreated}`);
    console.log(`   Workflows Started: ${workflowsStarted}`);
    console.log(`   Skipped: ${skipped}`);
    console.log(`\n📊 Monitor workflows at: http://localhost:8080`);

  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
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
createTasksAndProcess();
