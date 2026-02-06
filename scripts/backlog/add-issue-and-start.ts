#!/usr/bin/env tsx
/**
 * Add GitHub Issue as Task and Start Agent
 * Creates a task from a GitHub issue and starts agent workflow
 */

import { createProjectDatabase } from '../../src/database/db.js';
import { ProjectRepository } from '../../src/database/repositories/project.repository.js';
import { TaskRepository } from '../../src/database/repositories/task.repository.js';
import { taskService } from '../../src/services/task.service.js';
import { createTemporalClient } from '../../src/temporal/client.js';
import { agentCoordinationWorkflow } from '../../src/temporal/workflows/agent-coordination.workflow.js';
import { getTemporalConfig, getTemporalTimeoutConfig } from '../../src/config/temporal.config.js';
import { githubCLI } from '../../src/services/github-cli.service.js';

const workspacePath = '/workspaces/numrh-development-platform';
const issueNumber = 33;
const repo = 'morghim/numrh-development-platform';

async function addIssueAndStart() {
  console.log('🚀 Adding GitHub Issue as Task and Starting Agent\n');
  console.log('='.repeat(60) + '\n');

  // Step 1: Get project
  const db = createProjectDatabase(workspacePath);
  await db.initialize();
  
  try {
    const projectRepo = new ProjectRepository(db);
    const projects = projectRepo.getAll();
    const project = projects.find(p => p.workspacePath === workspacePath);
    
    if (!project) {
      console.error('❌ Project not found');
      process.exit(1);
    }
    
    console.log(`✅ Project found: ${project.name}`);
    console.log(`   Project ID: ${project.id}\n`);

    // Step 2: Get GitHub issue details
    console.log(`📋 Fetching GitHub issue #${issueNumber}...`);
    const issue = await githubCLI.getIssue(repo, issueNumber);
    console.log(`✅ Issue found: ${issue.title}\n`);

    // Step 3: Check if task already exists
    const taskRepo = new TaskRepository(db);
    const existingTask = taskRepo.getByGitHubIssueNumber(issueNumber);
    
    let task;
    if (existingTask) {
      console.log(`ℹ️  Task already exists: ${existingTask.id}`);
      task = existingTask;
    } else {
      // Step 4: Create task from issue
      console.log('📝 Creating task from issue...');
      task = await taskService.createTask(workspacePath, {
        projectId: project.id,
        githubIssueNumber: issueNumber,
        title: issue.title,
        description: issue.body || '',
        state: 'BACKLOG',
        priority: 'MEDIUM',
        filesToModify: [],
        filesToRead: [],
        filesToIgnore: [],
        dependencies: [],
        blockers: [],
      });
      console.log(`✅ Task created: ${task.id}\n`);
    }

    // Step 5: Start agent workflow
    console.log('🤖 Starting agent workflow...');
    const client = await createTemporalClient();
    const temporalCfg = getTemporalConfig();
    const temporalTimeouts = getTemporalTimeoutConfig();
    
    const sanitizedTaskId = task.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const workflowId = `task-${sanitizedTaskId}-${Date.now()}`;
    
    const prompt = `Task: ${task.title}\n\n${task.description || ''}`;
    
    const handle = await client.workflow.start(agentCoordinationWorkflow, {
      taskQueue: temporalCfg.taskQueue,
      workflowId,
      args: [
        {
          workspacePath,
          taskId: task.id,
          prompt,
          agentActivityTimeoutMs: temporalTimeouts.agentActivityTimeoutMs,
          agentProcessTimeoutMs: temporalTimeouts.agentProcessTimeoutMs,
        },
      ],
    });

    console.log('✅ Agent workflow started!');
    console.log(`   Workflow ID: ${handle.workflowId}`);
    console.log(`   Task ID: ${task.id}`);
    console.log(`   Task: ${task.title}`);
    console.log(`\n📊 Monitor workflow:`);
    console.log(`   Temporal UI: http://localhost:8080`);
    console.log(`   CLI: npm run cli workflow status ${handle.workflowId}`);
    
    await client.connection.close();
  } finally {
    db.close();
  }
}

addIssueAndStart().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
