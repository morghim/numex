/**
 * Workspace CLI Commands
 * Commands for managing agent workspaces
 */

import { Command } from 'commander';
import { agentWorkspaceService } from '../../services/agent-workspace.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { agentService } from '../../services/agent.service.js';
import { taskService } from '../../services/task.service.js';
import { logger } from '../../utils/logger.js';

export function registerWorkspaceCommands(program: Command) {
  const workspaceCmd = program
    .command('workspace')
    .description('Manage agent workspaces')
    .alias('ws');

  // List workspaces
  workspaceCmd
    .command('list')
    .description('List all agent workspaces')
    .option('--workspace <path>', 'Project workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const workspaces = await agentWorkspaceService.listAgentWorkspaces(workspacePath);

        if (options.json) {
          logger.info(JSON.stringify(workspaces, null, 2));
          return;
        }

        formatSection('Agent Workspaces');
        if (workspaces.length === 0) {
          formatInfo('No agent workspaces found');
          return;
        }

        const tableData = await Promise.all(
          workspaces.map(async (wsPath) => {
            const info = await agentWorkspaceService.getWorkspaceInfo(wsPath);
            const name = wsPath.split('/').pop() || wsPath;
            return {
              Name: name.substring(0, 50) + (name.length > 50 ? '...' : ''),
              Path: wsPath.substring(0, 60) + (wsPath.length > 60 ? '...' : ''),
              Files: info.fileCount.toString(),
              Size: `${(info.size / 1024 / 1024).toFixed(2)} MB`,
            };
          })
        );

        formatTable(tableData, ['Name', 'Path', 'Files', 'Size']);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Show workspace info
  workspaceCmd
    .command('info')
    .description('Show workspace information')
    .argument('<workspace-path>', 'Workspace path')
    .action(async (workspacePath) => {
      try {
        const info = await agentWorkspaceService.getWorkspaceInfo(workspacePath);

        formatSection('Workspace Information');
        logger.info(`Path: ${workspacePath}`);
        logger.info(`Exists: ${info.exists ? 'Yes' : 'No'}`);
        if (info.exists) {
          logger.info(`Files: ${info.fileCount}`);
          logger.info(`Size: ${(info.size / 1024 / 1024).toFixed(2)} MB`);
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Create workspace for agent and task
  workspaceCmd
    .command('create')
    .description('Create agent workspace for task')
    .argument('<agent-id>', 'Agent ID')
    .argument('<task-id>', 'Task ID')
    .option('--workspace <path>', 'Project workspace path')
    .action(async (agentId, taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get agent and task
        const agent = await agentService.getAgent(workspacePath, agentId);
        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError('Task not found');
          process.exit(1);
        }

        formatInfo(`Creating workspace for ${agent.name} working on task: ${task.title}`);

        const agentWorkspacePath = await agentWorkspaceService.createAgentWorkspace(
          workspacePath,
          agent.id,
          agent.type,
          task.id,
          task.sessionId || undefined
        );

        formatSuccess(`Agent workspace created: ${agentWorkspacePath}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Cleanup workspace
  workspaceCmd
    .command('cleanup')
    .description('Cleanup agent workspace')
    .argument('<workspace-path>', 'Workspace path')
    .option('--force', 'Force cleanup')
    .action(async (workspacePath, options) => {
      try {
        if (!options.force) {
          const { confirm } = await import('inquirer').then((m) =>
            m.default.prompt([
              {
                type: 'confirm',
                name: 'confirm',
                message: `Are you sure you want to cleanup workspace: ${workspacePath}?`,
                default: false,
              },
            ])
          );

          if (!confirm) {
            formatInfo('Cancelled');
            return;
          }
        }

        await agentWorkspaceService.cleanupAgentWorkspace(workspacePath);
        formatSuccess(`Workspace cleaned up: ${workspacePath}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });
}
