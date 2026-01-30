/**
 * Task CLI Commands
 */

import { Command } from 'commander';
import { taskService } from '../../services/task.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject, selectTask, selectState, selectAgent } from '../utils/prompts.js';
import { validateState } from '../utils/validators.js';
import { logger } from '../../utils/logger.js';

export function registerTaskCommands(program: Command) {
  const taskCmd = program
    .command('task')
    .description('Manage tasks')
    .alias('t');

  // List tasks
  taskCmd
    .command('list')
    .description('List tasks')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--state <state>', 'Filter by state')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        let stateFilter: string | undefined = options.state;
        if (stateFilter && !validateState(stateFilter)) {
          formatError(`Invalid state: ${stateFilter}`);
          process.exit(1);
        }
        // Normalize state to uppercase to match database
        if (stateFilter) {
          stateFilter = stateFilter.toUpperCase();
        }

        const tasks = await taskService.getTasksByProject(workspacePath, stateFilter);

        if (options.json) {
          logger.info(JSON.stringify(tasks, null, 2));
          return;
        }

        formatSection('Tasks');
        if (tasks.length === 0) {
          formatInfo('No tasks found');
          return;
        }

        const tableData = tasks.map((task) => ({
          ID: task.id.length > 12 ? task.id.substring(0, 12) + '...' : task.id,
          Title: (task.title || '').length > 40 ? (task.title || '').substring(0, 40) + '...' : (task.title || ''),
          State: task.state,
          Priority: task.priority || '-',
          Agent: task.agent?.name || '-',
        }));

        formatTable(tableData, ['ID', 'Title', 'State', 'Priority', 'Agent']);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Show task
  taskCmd
    .command('show')
    .description('Show task details')
    .argument('<task-id>', 'Task ID')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError(`Task "${taskId}" not found in workspace: ${workspacePath}`);
          
          // Show available tasks to help user
          logger.info('\n💡 Available tasks in this workspace:');
          try {
            const allTasks = await taskService.getTasksByProject(workspacePath);
            if (allTasks.length === 0) {
              logger.info('   No tasks found in this workspace.');
              logger.info('\n📝 Suggestions:');
              logger.info('   1. Check if you\'re using the correct workspace path');
              logger.info('   2. List tasks: npm run cli task list --workspace ' + workspacePath);
            } else {
              // Show first 5 tasks
              const tasksToShow = allTasks.slice(0, 5);
              logger.info(`   Found ${allTasks.length} task(s). Showing first ${tasksToShow.length}:`);
              tasksToShow.forEach((t) => {
                const titlePreview = (t.title || 'Untitled').length > 40 
                  ? (t.title || 'Untitled').substring(0, 40) + '...' 
                  : (t.title || 'Untitled');
                logger.info(`   - ${t.id} | ${t.state} | ${titlePreview}`);
              });
              
              if (allTasks.length > 5) {
                logger.info(`   ... and ${allTasks.length - 5} more (use 'task list' to see all)`);
              }
            }
          } catch (listError: any) {
            logger.info(`   Error listing tasks: ${listError.message}`);
          }
          
          process.exit(1);
        }

        if (options.json) {
          logger.info(JSON.stringify(task, null, 2));
          return;
        }

        formatSection('Task Details');
        logger.info(`ID: ${task.id}`);
        logger.info(`Title: ${task.title || 'Untitled Task'}`);
        logger.info(`Description: ${task.description || '-'}`);
        logger.info(`State: ${task.state}`);
        logger.info(`Priority: ${task.priority || '-'}`);
        logger.info(`Assigned Agent: ${task.agent?.name || '-'}`);
        logger.info(`Workspace: ${task.workspacePath || '-'}`);
        logger.info(`Session ID: ${task.sessionId || '-'}`);
        logger.info(`Dependencies: ${task.dependencies.length > 0 ? task.dependencies.join(', ') : 'None'}`);
        logger.info(`Blockers: ${task.blockers.length > 0 ? task.blockers.join(', ') : 'None'}`);
        logger.info(`Created: ${task.createdAt}`);
        logger.info(`Updated: ${task.updatedAt}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Move task state
  taskCmd
    .command('move')
    .description('Move task to new state')
    .argument('<task-id>', 'Task ID')
    .argument('[state]', 'New state')
    .option('--workspace <path>', 'Workspace path')
    .action(async (taskId, newState, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError('Task not found');
          process.exit(1);
        }

        let state = newState || (await selectState(task.state));

        if (!state) {
          formatError('No state selected');
          process.exit(1);
        }

        if (!validateState(state)) {
          formatError(`Invalid state: ${state}`);
          process.exit(1);
        }
        
        // Normalize state to uppercase to match database
        state = state.toUpperCase();

        await taskService.updateTaskState(workspacePath, taskId, state);
        formatSuccess(`Task ${taskId} moved to ${state}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Assign task
  taskCmd
    .command('assign')
    .description('Assign task to agent')
    .argument('<task-id>', 'Task ID')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (taskId, agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const { agentService } = await import('../../services/agent.service.js');
        const agents = await agentService.getAgents(workspacePath, true);

        const selectedAgentId = agentId || (await selectAgent(workspacePath, agents));

        if (!selectedAgentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await taskService.assignTask(workspacePath, taskId, selectedAgentId);
        const agent = agents.find((a) => a.id === selectedAgentId);
        formatSuccess(`Task ${taskId} assigned to ${agent?.name || selectedAgentId}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Start agent work on task
  taskCmd
    .command('start')
    .description('Start agent workflow for a task')
    .argument('<task-id>', 'Task ID')
    .option('--workspace <path>', 'Workspace path')
    .option('--prompt <prompt>', 'Custom prompt for agent')
    .action(async (taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get task
        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError('Task not found');
          process.exit(1);
        }

        formatSection('Starting Agent Workflow');
        formatInfo(`Task: ${task.title || 'Untitled Task'}`);
        formatInfo(`Task ID: ${task.id}`);

        // Build prompt
        const prompt = options.prompt || `Task: ${task.title || 'Untitled Task'}\n${task.description ? `Context: ${task.description}` : ''}`;

        // Start workflow via Temporal
        const { createTemporalClient } = await import('../../temporal/client.js');
        const { agentCoordinationWorkflow } = await import('../../temporal/workflows/agent-coordination.workflow.js');
        const { getTemporalConfig, getTemporalTimeoutConfig } = await import('../../config/temporal.config.js');

        formatInfo('Connecting to Temporal...');
        const client = await createTemporalClient();
        const temporalCfg = getTemporalConfig();
        const temporalTimeouts = getTemporalTimeoutConfig();
        
        // Sanitize workflow ID: remove special characters that might cause issues
        const sanitizedTaskId = taskId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const workflowId = `task-${sanitizedTaskId}-${Date.now()}`;
        
        formatInfo('Starting agent coordination workflow...');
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
              subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
              enableSubagents: process.env.ENABLE_SUBAGENTS !== 'false',
            },
          ],
        });

        formatSuccess(`✅ Agent workflow started!`);
        logger.info(`   Workflow ID: ${handle.workflowId}`);
        logger.info(`   Task ID: ${task.id}`);
        logger.info(`   Task: ${task.title || 'Untitled Task'}`);
        logger.info(`\n📊 Monitor workflow:`);
        logger.info(`   Temporal UI: http://localhost:8080`);
        logger.info(`   CLI: npm run cli workflow status ${handle.workflowId}`);
      } catch (error: any) {
        formatError(error.message);
        if (error.stack) {
          logger.error(error.stack);
        }
        process.exit(1);
      }
    });

  // Analyze task execution steps
  taskCmd
    .command('analyze')
    .description('Analyze all execution steps and output for a task')
    .argument('<task-id>', 'Task ID')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError(`Task "${taskId}" not found in workspace: ${workspacePath}`);
          
          // Show available tasks to help user
          logger.info('\n💡 Available tasks in this workspace:');
          try {
            const allTasks = await taskService.getTasksByProject(workspacePath);
            if (allTasks.length === 0) {
              logger.info('   No tasks found in this workspace.');
              logger.info('\n📝 Suggestions:');
              logger.info('   1. Check if you\'re using the correct workspace path');
              logger.info('   2. List tasks: npm run cli task list --workspace ' + workspacePath);
              logger.info('   3. Check if tasks exist: npm run cli status tasks');
            } else {
              // Show first 10 tasks
              const tasksToShow = allTasks.slice(0, 10);
              logger.info(`   Found ${allTasks.length} task(s). Showing first ${tasksToShow.length}:`);
              tasksToShow.forEach((t) => {
                const titlePreview = (t.title || 'Untitled').length > 50 
                  ? (t.title || 'Untitled').substring(0, 50) + '...' 
                  : (t.title || 'Untitled');
                logger.info(`   - ${t.id.substring(0, 12)}... | ${t.state} | ${titlePreview}`);
              });
              
              if (allTasks.length > 10) {
                logger.info(`   ... and ${allTasks.length - 10} more tasks`);
              }
              
              // Try to find similar task IDs
              const similarTasks = allTasks.filter((t) => 
                t.id.toLowerCase().includes(taskId.toLowerCase()) || 
                taskId.toLowerCase().includes(t.id.toLowerCase().substring(0, 8))
              );
              
              if (similarTasks.length > 0) {
                logger.info('\n🔍 Similar task IDs found:');
                similarTasks.forEach((t) => {
                  logger.info(`   - ${t.id} | ${t.title || 'Untitled'}`);
                });
              }
              
              logger.info('\n📝 To analyze a task:');
              logger.info(`   npm run cli task analyze <task-id> --workspace ${workspacePath}`);
            }
          } catch (listError: any) {
            logger.info(`   Error listing tasks: ${listError.message}`);
          }
          
          process.exit(1);
        }

        formatSection('Task Execution Analysis');
        
        // Task basic info
        logger.info('\n📋 Task Information:');
        logger.info(`   ID: ${task.id}`);
        logger.info(`   Title: ${task.title || 'Untitled Task'}`);
        logger.info(`   State: ${task.state}`);
        logger.info(`   Priority: ${task.priority || '-'}`);
        logger.info(`   Assigned Agent: ${task.agent?.name || '-'} (${task.agent?.type || '-'})`);
        logger.info(`   Session ID: ${task.sessionId || '-'}`);
        logger.info(`   GitHub Issue: ${task.githubIssueNumber || '-'}`);
        logger.info(`   Created: ${task.createdAt}`);
        logger.info(`   Updated: ${task.updatedAt}`);

        // Dependencies
        if (task.dependencies.length > 0 || task.blockers.length > 0) {
          logger.info('\n🔗 Dependencies:');
          if (task.dependencies.length > 0) {
            logger.info(`   Dependencies: ${task.dependencies.join(', ')}`);
          }
          if (task.blockers.length > 0) {
            logger.info(`   Blockers: ${task.blockers.join(', ')}`);
          }
        }

        // Files to modify/read
        if (task.filesToModify?.length || task.filesToRead?.length) {
          logger.info('\n📁 Files:');
          if (task.filesToModify?.length) {
            logger.info(`   To Modify: ${task.filesToModify.join(', ')}`);
          }
          if (task.filesToRead?.length) {
            logger.info(`   To Read: ${task.filesToRead.join(', ')}`);
          }
        }

        // Try to find workflow by task ID pattern and show execution details
        logger.info('\n🔄 Workflow Execution Status:');
        let workflowFound = false;
        let workflowStatus = 'UNKNOWN';
        let workflowId: string | null = null;
        
        try {
          const { createTemporalClient } = await import('../../temporal/client.js');
          const client = await createTemporalClient();
          
          // Search for workflow with task ID in workflow ID
          // Workflow ID format: task-<sanitized-task-id>-<timestamp>
          const sanitizedTaskId = taskId.replace(/[^a-zA-Z0-9_-]/g, '_');
          
          // Try exact match first (without timestamp)
          const possibleWorkflowIds = [
            `task-${sanitizedTaskId}`,
            // Also try with common timestamp patterns if we have recent workflows
          ];
          
          for (const possibleId of possibleWorkflowIds) {
            try {
              const handle = client.workflow.getHandle(possibleId);
              const description = await handle.describe();
              
              workflowFound = true;
              workflowId = description.workflowId;
              workflowStatus = description.status?.name || description.status || 'UNKNOWN';
              
              logger.info(`   ✅ Workflow Found:`);
              logger.info(`      ID: ${description.workflowId}`);
              logger.info(`      Status: ${workflowStatus}`);
              logger.info(`      Type: ${(description as any).workflowType?.name || 'agentCoordinationWorkflow'}`);
              logger.info(`      Start Time: ${description.startTime || 'Unknown'}`);
              
              if (description.closeTime) {
                logger.info(`      Close Time: ${description.closeTime}`);
                const duration = new Date(description.closeTime).getTime() - new Date(description.startTime).getTime();
                logger.info(`      Duration: ${Math.round(duration / 1000)}s`);
              } else {
                const runningDuration = Date.now() - new Date(description.startTime).getTime();
                logger.info(`      Running for: ${Math.round(runningDuration / 1000)}s`);
              }
              
              // Try to get result if completed
              if (workflowStatus === 'COMPLETED') {
                try {
                  const result = await handle.result();
                  logger.info(`\n   📊 Workflow Result:`);
                  logger.info(`      Success: ${result.success ? '✅' : '❌'}`);
                  if (result.sessionId) {
                    logger.info(`      Session ID: ${result.sessionId}`);
                  }
                  if (result.prInfo) {
                    logger.info(`      PR Created: #${result.prInfo.number} - ${result.prInfo.title}`);
                    logger.info(`      PR URL: ${result.prInfo.url}`);
                  }
                  if (result.error) {
                    logger.info(`      Error: ${result.error}`);
                  }
                  if (result.response) {
                    const responsePreview = result.response.length > 200 
                      ? result.response.substring(0, 200) + '...' 
                      : result.response;
                    logger.info(`      Agent Response Preview: ${responsePreview}`);
                  }
                } catch (resultError: any) {
                  // Result might not be available yet
                  logger.info(`      Result: Not available (workflow may still be processing)`);
                }
              } else if (workflowStatus === 'RUNNING') {
                logger.info(`\n   ⏳ Workflow is currently running...`);
                logger.info(`      Current Step: Based on task state "${task.state}"`);
                
                // Estimate current step based on task state
                const stepMap: Record<string, string> = {
                  'BACKLOG': '1. Task created, waiting to start',
                  'IN_PROGRESS': '2-7. Agent matching, assignment, workspace creation, or execution',
                  'TESTING': '8. Agent completed, testing phase',
                  'DONE': '9-10. Completed, PR created (if applicable)',
                  'BLOCKED': 'Error occurred, workflow may be stuck',
                };
                
                const currentStep = stepMap[task.state] || 'Unknown step';
                logger.info(`      Estimated Progress: ${currentStep}`);
                logger.info(`\n   💡 To see real-time execution:`);
                logger.info(`      Temporal UI: http://localhost:8080`);
                logger.info(`      Search for workflow ID: ${workflowId}`);
              } else if (workflowStatus === 'FAILED' || workflowStatus === 'TIMED_OUT') {
                logger.info(`\n   ❌ Workflow ${workflowStatus.toLowerCase()}`);
                logger.info(`      Check Temporal UI for error details: http://localhost:8080`);
              }
              
              break; // Found workflow, exit loop
            } catch (wfError: any) {
              // Continue to next possible ID
              continue;
            }
          }
          
          if (!workflowFound) {
            logger.info(`   ⚠️  Workflow not found with exact ID pattern`);
            logger.info(`      Expected pattern: task-${sanitizedTaskId}-*`);
            logger.info(`\n   💡 To find workflow:`);
            logger.info(`      1. Check Temporal UI: http://localhost:8080`);
            logger.info(`      2. Search for workflows containing: "${taskId}"`);
            logger.info(`      3. Or check workflow list in Temporal UI`);
            
            // If task is IN_PROGRESS, workflow should exist
            if (task.state === 'IN_PROGRESS' || task.state === 'TESTING') {
              logger.info(`\n   ⚠️  Note: Task is ${task.state} but workflow not found.`);
              logger.info(`      This might indicate:`);
              logger.info(`      - Workflow ID uses different pattern`);
              logger.info(`      - Workflow was started manually`);
              logger.info(`      - Check Temporal UI for all running workflows`);
            }
          }
        } catch (error: any) {
          logger.info(`   ❌ Error connecting to Temporal: ${error.message}`);
          logger.info(`      Make sure Temporal is running: docker-compose up -d`);
          logger.info(`      Or check: docker ps | grep temporal`);
        }

        // Agent workspace info
        if (task.agent) {
          logger.info('\n💻 Agent Workspace:');
          logger.info(`   Agent: ${task.agent.name} (${task.agent.type})`);
          if (task.workspacePath) {
            logger.info(`   Workspace: ${task.workspacePath}`);
          }
        }

        // GitHub integration
        if (task.githubIssueNumber) {
          logger.info('\n🐙 GitHub Integration:');
          logger.info(`   Issue #${task.githubIssueNumber}`);
          logger.info(`   Check issue comments for agent progress updates`);
          
          try {
            const { projectService } = await import('../../services/project.service.js');
            const project = await projectService.getProjectByWorkspace(workspacePath);
            if (project?.project.githubRepo) {
              logger.info(`   Repo: ${project.project.githubRepo}`);
              logger.info(`   Issue URL: https://github.com/${project.project.githubRepo}/issues/${task.githubIssueNumber}`);
            }
          } catch {
            // Ignore errors
          }
        }

        // Execution steps summary with detailed status
        logger.info('\n📊 Execution Steps & Current Status:');
        
        // Determine which steps are completed based on task state and workflow status
        const isWorkflowRunning = workflowStatus === 'RUNNING';
        const isWorkflowCompleted = workflowStatus === 'COMPLETED';
        const isWorkflowFailed = workflowStatus === 'FAILED' || workflowStatus === 'TIMED_OUT';
        
        const steps = [
          { 
            step: '1. Task Created', 
            status: task.createdAt ? '✅' : '❌', 
            time: task.createdAt,
            activity: null,
            details: 'Task initialized in database'
          },
          { 
            step: '2. Workflow Started', 
            status: workflowFound ? '✅' : (isWorkflowRunning ? '⏳' : '❓'), 
            time: workflowFound ? 'Started' : '-',
            activity: 'agentCoordinationWorkflow',
            details: workflowFound ? `Workflow ID: ${workflowId}` : 'Workflow not found'
          },
          { 
            step: '3. Agent Matched', 
            status: task.agent ? '✅' : (task.state !== 'BACKLOG' ? '⏳' : '⏸️'), 
            time: '-',
            activity: 'matchAgentToTaskActivity',
            details: task.agent ? `${task.agent.name} (${task.agent.type})` : 'Waiting for agent matching'
          },
          { 
            step: '4. Task Assigned', 
            status: task.assignedAgent || task.agent ? '✅' : (task.state !== 'BACKLOG' ? '⏳' : '⏸️'), 
            time: '-',
            activity: 'assignTaskActivity',
            details: task.assignedAgent ? 'Agent assigned' : 'Waiting for assignment'
          },
          { 
            step: '5. State → IN_PROGRESS', 
            status: task.state === 'IN_PROGRESS' || task.state === 'TESTING' || task.state === 'DONE' ? '✅' : (task.state === 'BACKLOG' ? '⏸️' : '❌'), 
            time: task.state === 'IN_PROGRESS' ? task.updatedAt : '-',
            activity: 'updateTaskStateActivity',
            details: `Current state: ${task.state}`
          },
          { 
            step: '6. Workspace Created', 
            status: task.workspacePath ? '✅' : (task.state === 'IN_PROGRESS' ? '⏳' : '⏸️'), 
            time: '-',
            activity: 'createAgentWorkspaceActivity',
            details: task.workspacePath ? `Path: ${task.workspacePath}` : 'Workspace creation pending'
          },
          { 
            step: '7. Context Loaded', 
            status: task.state === 'IN_PROGRESS' || task.state === 'TESTING' || task.state === 'DONE' ? '✅' : '⏸️', 
            time: '-',
            activity: 'getTaskContextActivity',
            details: 'Knowledge base context loaded'
          },
          { 
            step: '8. Agent Executing', 
            status: task.sessionId ? '✅' : (task.state === 'IN_PROGRESS' ? '⏳' : '⏸️'), 
            time: '-',
            activity: 'getAgentResponseActivity',
            details: task.sessionId ? `Session: ${task.sessionId}` : (isWorkflowRunning ? 'Agent is processing...' : 'Waiting for execution')
          },
          { 
            step: '9. State → TESTING', 
            status: task.state === 'TESTING' || task.state === 'DONE' ? '✅' : (task.state === 'IN_PROGRESS' ? '⏳' : '⏸️'), 
            time: task.state === 'TESTING' ? task.updatedAt : '-',
            activity: 'updateTaskStateActivity',
            details: task.state === 'TESTING' ? 'Agent work completed' : 'Waiting for completion'
          },
          { 
            step: '10. PR Created (if needed)', 
            status: task.state === 'DONE' ? '✅' : (task.state === 'TESTING' ? '⏳' : '⏸️'), 
            time: '-',
            activity: 'createDraftPullRequestActivity',
            details: 'Draft PR created for long tasks'
          },
        ];

        steps.forEach((s) => {
          const timeStr = s.time !== '-' ? ` (${s.time})` : '';
          const detailsStr = s.details ? ` - ${s.details}` : '';
          logger.info(`   ${s.status} ${s.step}${timeStr}${detailsStr}`);
          if (s.activity && isWorkflowRunning && s.status === '⏳') {
            logger.info(`      ↳ Activity: ${s.activity} (in progress)`);
          }
        });

        // Show workflow output summary
        if (workflowFound && workflowStatus === 'COMPLETED') {
          logger.info('\n✅ Workflow Completed Successfully');
        } else if (workflowFound && isWorkflowRunning) {
          logger.info('\n⏳ Workflow Currently Running');
          logger.info(`   Current Step: Based on task state "${task.state}"`);
          if (task.state === 'IN_PROGRESS') {
            logger.info(`   Likely executing: Agent matching, workspace creation, or agent execution`);
          }
        } else if (isWorkflowFailed) {
          logger.info('\n❌ Workflow Failed or Timed Out');
          logger.info(`   Check Temporal UI for detailed error information`);
        }

        // Next steps
        logger.info('\n🔍 How to View Detailed Execution:');
        if (workflowId) {
          logger.info(`   1. View workflow details: npm run cli workflow status ${workflowId}`);
        } else {
          logger.info(`   1. Find workflow ID in Temporal UI: http://localhost:8080`);
        }
        logger.info(`   2. Real-time monitoring: http://localhost:8080 (search for "${taskId}")`);
        logger.info(`   3. View task details: npm run cli task show ${taskId}`);
        logger.info(`   4. Check all tasks: npm run cli status tasks --state ${task.state}`);
        
        if (isWorkflowRunning) {
          logger.info(`\n💡 Tip: Run this command again to see updated status`);
          logger.info(`   Or watch in Temporal UI for real-time updates`);
        }
        
        if (options.json) {
          logger.info('\n' + JSON.stringify({
            task,
            analysis: {
              workflowIdPattern: `task-${taskId.replace(/[^a-zA-Z0-9_-]/g, '_')}-*`,
              steps: steps.map(s => ({ step: s.step, status: s.status })),
            },
          }, null, 2));
        }
      } catch (error: any) {
        formatError(error.message);
        if (error.stack) {
          logger.error(error.stack);
        }
        process.exit(1);
      }
    });

  // Start agent work on multiple tasks from backlog
  taskCmd
    .command('start-backlog')
    .description('Start agent workflows for backlog tasks')
    .option('--workspace <path>', 'Workspace path')
    .option('--limit <n>', 'Maximum number of tasks to start', '5')
    .option('--state <state>', 'Task state to process (default: BACKLOG)', 'BACKLOG')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const limit = parseInt(options.limit || '5', 10);
        const state = (options.state || 'BACKLOG').toUpperCase();

        formatSection('Starting Agent Workflows for Tasks');
        formatInfo(`State: ${state}`);
        formatInfo(`Limit: ${limit} tasks`);

        // Get tasks
        const tasks = await taskService.getTasksByProject(workspacePath, state);
        const tasksToProcess = tasks.slice(0, limit);

        if (tasksToProcess.length === 0) {
          formatInfo(`No tasks found in ${state} state`);
          return;
        }

        formatInfo(`Found ${tasks.length} task(s), processing ${tasksToProcess.length}...\n`);

        // Start workflows
        const { createTemporalClient } = await import('../../temporal/client.js');
        const { agentCoordinationWorkflow } = await import('../../temporal/workflows/agent-coordination.workflow.js');
        const { getTemporalConfig, getTemporalTimeoutConfig } = await import('../../config/temporal.config.js');

        formatInfo('Connecting to Temporal...');
        const client = await createTemporalClient();
        const temporalCfg = getTemporalConfig();
        const temporalTimeouts = getTemporalTimeoutConfig();

        const startedWorkflows: Array<{ taskId: string; workflowId: string; title: string }> = [];

        for (const task of tasksToProcess) {
          try {
            const titlePreview = (task.title || '').length > 50 
              ? (task.title || '').substring(0, 50) + '...' 
              : (task.title || '');
            formatInfo(`Starting workflow for: ${titlePreview}`);
            
            const prompt = `Task: ${task.title || 'Untitled Task'}\n${task.description ? `Context: ${task.description}` : ''}`;
            // Sanitize workflow ID: remove special characters that might cause issues
            const sanitizedTaskId = task.id.replace(/[^a-zA-Z0-9_-]/g, '_');
            const workflowId = `task-${sanitizedTaskId}-${Date.now()}`;
            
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
                  subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
                  enableSubagents: process.env.ENABLE_SUBAGENTS !== 'false',
                },
              ],
            });

            startedWorkflows.push({
              taskId: task.id,
              workflowId: handle.workflowId,
              title: task.title,
            });

            formatSuccess(`   ✅ Started: ${handle.workflowId}`);
          } catch (error: any) {
            formatError(`   ❌ Failed for task ${task.id}: ${error.message}`);
          }
        }

        formatSection('Summary');
        formatSuccess(`✅ Started ${startedWorkflows.length} workflow(s)`);
        logger.info(`\n📊 Monitor workflows:`);
        logger.info(`   Temporal UI: http://localhost:8080`);
        startedWorkflows.forEach((wf) => {
          const titlePreview = (wf.title || '').length > 40 
            ? (wf.title || '').substring(0, 40) + '...' 
            : (wf.title || '');
          logger.info(`   - ${titlePreview}: ${wf.workflowId}`);
        });
      } catch (error: any) {
        formatError(error.message);
        if (error.stack) {
          logger.error(error.stack);
        }
        process.exit(1);
      }
    });
}
