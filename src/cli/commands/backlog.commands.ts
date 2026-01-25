/**
 * Backlog CLI Commands
 * Commands for managing GitHub Project backlog
 */

import { Command } from 'commander';
import { githubProjectBacklogService } from '../../services/github-project-backlog.service.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { projectService } from '../../services/project.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

export function registerBacklogCommands(program: Command) {
  const backlogCmd = program
    .command('backlog')
    .description('Manage GitHub Project backlog')
    .alias('bl');

  // Add task to backlog
  backlogCmd
    .command('add')
    .description('Add task to GitHub Project backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--issue <number>', 'Issue number (if adding existing issue)')
    .option('--title <title>', 'Task title (if creating new issue)')
    .option('--body <body>', 'Task description')
    .option('--labels <labels>', 'Comma-separated labels')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = options.repo || project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified');
          process.exit(1);
        }

        const projectId = options.projectId || project.project.githubProjectId;
        if (!projectId) {
          formatError('GitHub Project ID not configured');
          process.exit(1);
        }

        formatSection('Adding Task to Backlog');

        let result;
        if (options.issue) {
          // Add existing issue
          formatInfo(`Adding existing issue #${options.issue} to backlog...`);
          result = await githubProjectBacklogService.addExistingIssueToBacklog(
            projectId,
            repo,
            parseInt(options.issue, 10)
          );
        } else if (options.title) {
          // Create new issue and add to backlog
          formatInfo(`Creating new issue and adding to backlog...`);
          result = await githubProjectBacklogService.createIssueAndAddToBacklog({
            projectId,
            repo,
            issueNumber: 0, // Auto-assigned
            title: options.title,
            body: options.body,
            labels: options.labels ? options.labels.split(',') : undefined,
          });
        } else {
          formatError('Either --issue or --title must be provided');
          process.exit(1);
        }

        if (result.success) {
          formatSuccess(`✅ Task added to backlog!`);
          console.log(`   Issue: #${result.issueNumber}`);
          if (result.projectItemId) {
            console.log(`   Project Item ID: ${result.projectItemId}`);
          }
        } else {
          formatError(`Failed to add task: ${result.error}`);
          process.exit(1);
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // List backlog items
  backlogCmd
    .command('list')
    .description('List items in GitHub Project backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const projectId = options.projectId || project.project.githubProjectId;
        if (!projectId) {
          formatError('GitHub Project ID not configured');
          process.exit(1);
        }

        formatSection('Backlog Items');

        const items = await githubProjectBacklogService.getBacklogItems(projectId);

        if (options.json) {
          console.log(JSON.stringify(items, null, 2));
          return;
        }

        if (items.length === 0) {
          formatInfo('No items in backlog');
          return;
        }

        const tableData = items.map(item => ({
          'Issue #': item.content.number.toString(),
          'Title': item.content.title.substring(0, 50) + (item.content.title.length > 50 ? '...' : ''),
          'URL': item.content.url,
        }));

        formatTable(tableData, ['Issue #', 'Title', 'URL']);
        console.log(`\nTotal: ${items.length} item(s) in backlog`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Move item to backlog
  backlogCmd
    .command('move')
    .description('Move project item to backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .argument('<item-id>', 'Project item ID')
    .action(async (itemId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const projectId = options.projectId || project.project.githubProjectId;
        if (!projectId) {
          formatError('GitHub Project ID not configured');
          process.exit(1);
        }

        formatSection('Moving Item to Backlog');
        formatInfo(`Moving item ${itemId} to backlog...`);

        await githubProjectBacklogService.moveItemToBacklog(projectId, itemId);

        formatSuccess(`✅ Item moved to backlog`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Add multiple tasks
  backlogCmd
    .command('add-multiple')
    .description('Add multiple tasks to backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--file <path>', 'JSON file with tasks array')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = options.repo || project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified');
          process.exit(1);
        }

        const projectId = options.projectId || project.project.githubProjectId;
        if (!projectId) {
          formatError('GitHub Project ID not configured');
          process.exit(1);
        }

        if (!options.file) {
          formatError('--file option is required');
          process.exit(1);
        }

        // Read tasks from file
        const { promises: fs } = await import('fs');
        const fileContent = await fs.readFile(options.file, 'utf-8');
        const tasks = JSON.parse(fileContent);

        if (!Array.isArray(tasks)) {
          formatError('Tasks file must contain an array');
          process.exit(1);
        }

        formatSection('Adding Multiple Tasks to Backlog');
        formatInfo(`Adding ${tasks.length} task(s)...`);

        const results = await githubProjectBacklogService.addMultipleTasksToBacklog(
          projectId,
          repo,
          tasks
        );

        const successCount = results.filter(r => r.success).length;
        const failCount = results.filter(r => !r.success).length;

        formatSuccess(`✅ Added ${successCount} task(s) to backlog`);
        if (failCount > 0) {
          formatError(`❌ Failed to add ${failCount} task(s)`);
          results.filter(r => !r.success).forEach(r => {
            console.log(`   Issue #${r.issueNumber}: ${r.error}`);
          });
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });
}
