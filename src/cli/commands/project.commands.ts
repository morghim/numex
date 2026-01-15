/**
 * Project CLI Commands
 */

import { Command } from 'commander';
import { projectService } from '../../services/project.service';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output';
import { selectProject } from '../utils/prompts';
import { validateProjectName, validateGitHubRepo } from '../utils/validators';
import path from 'path';

export function registerProjectCommands(program: Command) {
  const projectCmd = program
    .command('project')
    .description('Manage projects')
    .alias('p');

  // List projects
  projectCmd
    .command('list')
    .description('List all projects')
    .alias('ls')
    .action(async () => {
      try {
        formatSection('Projects');
        // TODO: Implement global project registry
        formatInfo('Project listing will be available after implementing global registry');
        formatInfo('For now, projects are stored in their workspace directories');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Add project
  projectCmd
    .command('add')
    .description('Add a new project')
    .argument('<name>', 'Project name')
    .argument('<github-repo>', 'GitHub repository (owner/repo)')
    .argument('<workspace-path>', 'Workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .action(async (name, githubRepo, workspacePath, options) => {
      try {
        if (!validateProjectName(name)) {
          formatError('Invalid project name. Use only letters, numbers, underscores, and hyphens.');
          process.exit(1);
        }

        if (!validateGitHubRepo(githubRepo)) {
          formatError('Invalid GitHub repository format. Use: owner/repo');
          process.exit(1);
        }

        formatInfo(`Adding project: ${name}`);
        formatInfo(`Repository: ${githubRepo}`);
        formatInfo(`Workspace: ${workspacePath}`);
        formatInfo('');
        formatInfo('Please run: npm run init');
        formatInfo('This will create the project with codebase analysis and agent setup.');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Show project
  projectCmd
    .command('show')
    .description('Show project details')
    .argument('[name]', 'Project name')
    .option('--workspace <path>', 'Workspace path')
    .action(async (name, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        formatSection('Project Details');
        console.log(`Name: ${project.project.name}`);
        console.log(`GitHub Repo: ${project.project.githubRepo}`);
        console.log(`Workspace: ${project.project.workspacePath}`);
        console.log(`Database: ${project.project.databasePath}`);
        console.log(`Agents: ${project.agents.length}`);
        console.log(`Created: ${project.project.createdAt}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Remove project
  projectCmd
    .command('remove')
    .description('Remove a project')
    .argument('[name]', 'Project name')
    .option('--workspace <path>', 'Workspace path')
    .option('--force', 'Force removal')
    .action(async (name, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!options.force) {
          const { confirm } = await import('inquirer').then((m) =>
            m.default.prompt([
              {
                type: 'confirm',
                name: 'confirm',
                message: `Are you sure you want to remove project at ${workspacePath}?`,
                default: false,
              },
            ])
          );

          if (!confirm) {
            formatInfo('Cancelled');
            return;
          }
        }

        formatInfo('Project removal not yet implemented');
        formatInfo('To remove a project, delete the workspace directory');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Project status
  projectCmd
    .command('status')
    .description('Show project status')
    .argument('[name]', 'Project name')
    .option('--workspace <path>', 'Workspace path')
    .action(async (name, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        formatSection('Project Status');
        console.log(`Status: ${project.project.active ? 'Active' : 'Inactive'}`);
        console.log(`Agents: ${project.agents.length} (${project.agents.filter((a) => a.enabled).length} enabled)`);
        console.log(`Last Updated: ${project.project.updatedAt}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
