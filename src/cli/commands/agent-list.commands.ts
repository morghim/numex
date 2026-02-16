/**
 * Agent CLI: list, show, todos
 */

import type { Command } from 'commander';
import { agentService } from '../../services/agent.service.js';
import { todoService } from '../../services/todo.service.js';
import { formatTable, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject, selectAgent } from '../utils/prompts.js';
import type { TodoStatus } from '../../database/repositories/todo.repository.js';

export function registerAgentListCommands(agentCmd: Command): void {
  agentCmd
    .command('list')
    .description('List agents')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--all', 'Show disabled agents')
    .option('--json', 'Output as JSON')
    .action(async (options: { workspace?: string; all?: boolean; json?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const agents = await agentService.getAgents(workspacePath, !options.all);

        if (options.json) {
          console.log(JSON.stringify(agents, null, 2));
          return;
        }

        formatSection('Agents');
        if (agents.length === 0) {
          formatInfo('No agents found');
          return;
        }

        const tableData = agents.map((agent) => ({
          Type: agent.type,
          Name: agent.name,
          Status: agent.enabled ? 'Enabled' : 'Disabled',
          Specializations: agent.specializations.slice(0, 2).join(', '),
          'File Patterns': agent.filePatterns.length,
        }));

        formatTable(tableData, ['Type', 'Name', 'Status', 'Specializations', 'File Patterns']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  agentCmd
    .command('show')
    .description('Show agent details')
    .argument('[agent-id]', 'Agent ID or type')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .option('--with-todos', 'Show todos assigned to agent')
    .action(async (agentId: string | undefined, options: { workspace?: string; json?: boolean; withTodos?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        let agent;
        if (agentId) {
          agent = await agentService.getAgent(workspacePath, agentId);
          if (!agent) {
            agent = await agentService.getAgentByType(workspacePath, agentId);
          }
        } else {
          const agents = await agentService.getAgents(workspacePath);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agent = await agentService.getAgent(workspacePath, selectedId);
          }
        }

        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        const todoStats = await todoService.getAgentTodoStats(workspacePath, agent.id);

        if (options.json) {
          const output: Record<string, unknown> = { ...agent };
          if (options.withTodos) {
            const todos = await todoService.getTodosByAgent(workspacePath, agent.id);
            output.todos = todos;
          }
          output.todoStats = todoStats;
          console.log(JSON.stringify(output, null, 2));
          return;
        }

        formatSection('Agent Details');
        console.log(`ID: ${agent.id}`);
        console.log(`Type: ${agent.type}`);
        console.log(`Name: ${agent.name}`);
        console.log(`Description: ${agent.description || '-'}`);
        console.log(`Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        console.log(`Specializations: ${agent.specializations.join(', ')}`);
        console.log(`Labels: ${agent.labels.join(', ')}`);
        console.log(`File Patterns: ${agent.filePatterns.length}`);
        console.log(`File Mappings: ${agent.fileMappings.length}`);
        console.log(`Max Concurrent Tasks: ${agent.limitsConfig.maxConcurrentTasks}`);
        console.log(`Timeout: ${agent.limitsConfig.timeout / 1000}s`);

        formatSection('Todo Summary');
        console.log(`Pending: ${todoStats.pending}`);
        console.log(`In Progress: ${todoStats.in_progress}`);
        console.log(`Completed: ${todoStats.completed}`);
        console.log(`Blocked: ${todoStats.blocked}`);

        if (options.withTodos) {
          const todos = await todoService.getTodosByAgent(workspacePath, agent.id);
          if (todos.length === 0) {
            formatInfo('\nNo todos assigned to this agent');
          } else {
            formatSection('Todos');
            const tableData = todos.map((todo) => ({
              ID: todo.id.length > 12 ? todo.id.substring(0, 12) + '...' : todo.id,
              Title: (todo.title || '').length > 40 ? (todo.title || '').substring(0, 40) + '...' : (todo.title || ''),
              Status: todo.status,
              Priority: todo.priority,
              Task: todo.taskId.length > 12 ? todo.taskId.substring(0, 12) + '...' : todo.taskId,
            }));
            formatTable(tableData, ['ID', 'Title', 'Status', 'Priority', 'Task']);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  agentCmd
    .command('todos')
    .description('List todos assigned to an agent')
    .argument('<agent-id>', 'Agent ID or type')
    .option('--workspace <path>', 'Workspace path')
    .option('--status <status>', 'Filter by status (pending, in_progress, completed, blocked)')
    .option('--json', 'Output as JSON')
    .action(async (agentId: string, options: { workspace?: string; status?: string; json?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        let agent = await agentService.getAgent(workspacePath, agentId);
        if (!agent) {
          agent = await agentService.getAgentByType(workspacePath, agentId);
        }

        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        let statusFilter: TodoStatus | undefined;
        if (options.status) {
          const validStatuses: TodoStatus[] = ['pending', 'in_progress', 'completed', 'blocked'];
          if (!validStatuses.includes(options.status as TodoStatus)) {
            formatError(`Invalid status: ${options.status}. Must be one of: ${validStatuses.join(', ')}`);
            process.exit(1);
          }
          statusFilter = options.status as TodoStatus;
        }

        const todos = await todoService.getTodosByAgent(workspacePath, agent.id, statusFilter);

        if (options.json) {
          console.log(JSON.stringify(todos, null, 2));
          return;
        }

        formatSection(`Todos for ${agent.name} (${agent.id})`);
        if (todos.length === 0) {
          formatInfo('No todos found');
          return;
        }

        const tableData = todos.map((todo) => ({
          ID: todo.id.length > 12 ? todo.id.substring(0, 12) + '...' : todo.id,
          Title: (todo.title || '').length > 40 ? (todo.title || '').substring(0, 40) + '...' : (todo.title || ''),
          Status: todo.status,
          Priority: todo.priority,
          Task: todo.taskId.length > 12 ? todo.taskId.substring(0, 12) + '...' : todo.taskId,
        }));

        formatTable(tableData, ['ID', 'Title', 'Status', 'Priority', 'Task']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
