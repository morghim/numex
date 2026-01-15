/**
 * Task CLI Commands
 */

import { Command } from 'commander';
import { taskService } from '../../services/task.service';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output';
import { selectProject, selectTask, selectState } from '../utils/prompts';
import { validateState } from '../utils/validators';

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
          console.log(JSON.stringify(tasks, null, 2));
          return;
        }

        formatSection('Tasks');
        if (tasks.length === 0) {
          formatInfo('No tasks found');
          return;
        }

        const tableData = tasks.map((task) => ({
          ID: task.id.substring(0, 12) + '...',
          Title: task.title.substring(0, 40) + (task.title.length > 40 ? '...' : ''),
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
          formatError('Task not found');
          process.exit(1);
        }

        if (options.json) {
          console.log(JSON.stringify(task, null, 2));
          return;
        }

        formatSection('Task Details');
        console.log(`ID: ${task.id}`);
        console.log(`Title: ${task.title}`);
        console.log(`Description: ${task.description || '-'}`);
        console.log(`State: ${task.state}`);
        console.log(`Priority: ${task.priority || '-'}`);
        console.log(`Assigned Agent: ${task.agent?.name || '-'}`);
        console.log(`Workspace: ${task.workspacePath || '-'}`);
        console.log(`Session ID: ${task.sessionId || '-'}`);
        console.log(`Dependencies: ${task.dependencies.length > 0 ? task.dependencies.join(', ') : 'None'}`);
        console.log(`Blockers: ${task.blockers.length > 0 ? task.blockers.join(', ') : 'None'}`);
        console.log(`Created: ${task.createdAt}`);
        console.log(`Updated: ${task.updatedAt}`);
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

        const { agentService } = await import('../../services/agent.service');
        const agents = await agentService.getAgents(workspacePath, true);

        const selectedAgentId = agentId || (await import('../utils/prompts').then((m) => m.selectAgent(workspacePath, agents)));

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
}
