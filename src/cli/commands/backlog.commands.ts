/**
 * Backlog CLI Commands
 * Commands for managing GitHub Project backlog
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { githubProjectBacklogService, StructuredTaskDetails } from '../../services/github-project-backlog.service.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { projectService } from '../../services/project.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

/**
 * Parse acceptance criteria from string (comma-separated or JSON array)
 */
function parseAcceptanceCriteria(input: string | undefined): string[] {
  if (!input) return [];
  
  // Try to parse as JSON array first
  try {
    const parsed = JSON.parse(input);
    if (Array.isArray(parsed)) {
      return parsed.filter(item => typeof item === 'string' && item.trim());
    }
  } catch {
    // Not JSON, treat as comma-separated
  }
  
  // Parse as comma-separated string
  return input
    .split(',')
    .map(item => item.trim())
    .filter(item => item.length > 0);
}

/**
 * Prompt for structured task details
 */
async function promptForStructuredDetails(title: string): Promise<StructuredTaskDetails> {
  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'description',
      message: 'Task description:',
      validate: (input: string) => input.trim().length > 0 || 'Description is required',
    },
    {
      type: 'input',
      name: 'acceptanceCriteria',
      message: 'Acceptance criteria (comma-separated or JSON array, press Enter to skip):',
      filter: (input: string) => {
        if (!input.trim()) return [];
        // Try JSON first
        try {
          const parsed = JSON.parse(input);
          if (Array.isArray(parsed)) {
            return parsed.filter(item => typeof item === 'string' && item.trim());
          }
        } catch {
          // Not JSON, treat as comma-separated
        }
        return input.split(',').map(item => item.trim()).filter(item => item.length > 0);
      },
    },
    {
      type: 'input',
      name: 'requirements',
      message: 'Requirements/dependencies (optional):',
    },
    {
      type: 'input',
      name: 'implementationNotes',
      message: 'Implementation notes (optional):',
    },
    {
      type: 'list',
      name: 'estimatedComplexity',
      message: 'Estimated complexity (optional):',
      choices: [
        { name: 'Skip', value: '' },
        { name: 'Low', value: 'Low' },
        { name: 'Medium', value: 'Medium' },
        { name: 'High', value: 'High' },
        { name: 'Custom', value: 'custom' },
      ],
    },
    {
      type: 'input',
      name: 'customComplexity',
      message: 'Enter custom complexity:',
      when: (answers: any) => answers.estimatedComplexity === 'custom',
      validate: (input: string) => input.trim().length > 0 || 'Complexity value is required',
    },
    {
      type: 'input',
      name: 'additionalContext',
      message: 'Additional context (optional):',
    },
  ]);

  return {
    description: answers.description,
    acceptanceCriteria: Array.isArray(answers.acceptanceCriteria) 
      ? answers.acceptanceCriteria 
      : [],
    requirements: answers.requirements || undefined,
    implementationNotes: answers.implementationNotes || undefined,
    estimatedComplexity: answers.customComplexity || answers.estimatedComplexity || undefined,
    additionalContext: answers.additionalContext || undefined,
  };
}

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
    .option('--body <body>', 'Task description (plain text, overrides structured options)')
    .option('--labels <labels>', 'Comma-separated labels')
    .option('--description <description>', 'Task description (for structured body)')
    .option('--acceptance-criteria <criteria>', 'Acceptance criteria (comma-separated or JSON array)')
    .option('--requirements <requirements>', 'Requirements/dependencies')
    .option('--implementation-notes <notes>', 'Implementation notes')
    .option('--estimated-complexity <complexity>', 'Estimated complexity/effort')
    .option('--additional-context <context>', 'Additional context')
    .option('--interactive', 'Enable interactive prompts for structured details')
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
          
          // Determine if we should use structured details
          let structuredDetails: StructuredTaskDetails | undefined;
          let body = options.body;
          
          // If --body is provided, use it directly (backward compatibility)
          // Otherwise, check for structured options or interactive mode
          if (!body) {
            const hasStructuredOptions = 
              options.description ||
              options.acceptanceCriteria ||
              options.requirements ||
              options.implementationNotes ||
              options.estimatedComplexity ||
              options.additionalContext;
            
            const shouldUseInteractive = options.interactive || (!hasStructuredOptions && !body);
            
            if (shouldUseInteractive) {
              // Use interactive prompts
              structuredDetails = await promptForStructuredDetails(options.title);
            } else if (hasStructuredOptions) {
              // Build structured details from CLI options
              structuredDetails = {
                description: options.description,
                acceptanceCriteria: parseAcceptanceCriteria(options.acceptanceCriteria),
                requirements: options.requirements,
                implementationNotes: options.implementationNotes,
                estimatedComplexity: options.estimatedComplexity,
                additionalContext: options.additionalContext,
              };
            }
          }
          
          result = await githubProjectBacklogService.createIssueAndAddToBacklog({
            projectId,
            repo,
            issueNumber: 0, // Auto-assigned
            title: options.title,
            body: body, // Use provided body if available
            labels: options.labels ? options.labels.split(',') : undefined,
            structuredDetails: structuredDetails,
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
