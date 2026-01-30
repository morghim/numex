/**
 * Project CLI Commands
 */

import { Command } from 'commander';
import { projectService } from '../../services/project.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { validateProjectName, validateGitHubRepo } from '../utils/validators.js';
import path from 'path';
import { logger } from '../../utils/logger.js';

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
        logger.info(`Name: ${project.project.name}`);
        logger.info(`GitHub Repo: ${project.project.githubRepo}`);
        logger.info(`GitHub Project ID: ${project.project.githubProjectId || 'Not configured'}`);
        logger.info(`Workspace: ${project.project.workspacePath}`);
        logger.info(`Database: ${project.project.databasePath}`);
        logger.info(`Agents: ${project.agents.length}`);
        logger.info(`Created: ${project.project.createdAt}`);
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
        logger.info(`Status: ${project.project.active ? 'Active' : 'Inactive'}`);
        logger.info(`Agents: ${project.agents.length} (${project.agents.filter((a) => a.enabled).length} enabled)`);
        logger.info(`Last Updated: ${project.project.updatedAt}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Configure GitHub Project
  projectCmd
    .command('configure-github')
    .description('Add or update GitHub Project ID for workspace')
    .option('--workspace <path>', 'Workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found. Please run: npm run init');
          process.exit(1);
        }

        formatSection('Configure GitHub Project');
        logger.info(`Project: ${project.project.name}`);
        logger.info(`Current GitHub Repo: ${project.project.githubRepo || 'Not set'}`);
        logger.info(`Current GitHub Project ID: ${project.project.githubProjectId || 'Not configured'}\n`);

        // Get GitHub Project ID
        let githubProjectId = options.projectId;
        let githubRepo = options.repo || project.project.githubRepo;

        if (!githubProjectId) {
          // Try to list projects and let user select
          try {
            const { githubCLI } = await import('../../services/github-cli.service.js');
            
            if (!githubRepo) {
              formatError('GitHub repository is required. Use --repo <owner/repo>');
              process.exit(1);
            }

            const [owner] = githubRepo.split('/');
            formatInfo('Fetching GitHub projects...');
            
            const projects = await githubCLI.listProjects(owner);
            
            if (projects.length === 0) {
              formatError('No GitHub projects found. Please provide --project-id directly.');
              process.exit(1);
            }

            const inquirer = await import('inquirer');
            const { selectedProject } = await inquirer.default.prompt([
              {
                type: 'list',
                name: 'selectedProject',
                message: 'Select GitHub Project:',
                choices: projects.map((p: any) => ({
                  name: `${p.title || p.name} (${p.number})`,
                  value: p.id,
                })),
              },
            ]);

            githubProjectId = selectedProject;
          } catch (error: any) {
            formatError(`Failed to fetch projects: ${error.message}`);
            formatInfo('Please provide --project-id directly');
            process.exit(1);
          }
        }

        // Fetch project details to get number and owner
        let projectNumber: number | undefined;
        let projectOwner: string | undefined;

        if (githubProjectId) {
          try {
            const { githubCLI } = await import('../../services/github-cli.service.js');
            formatInfo('Fetching project details from GitHub...');
            
            // Try to get project details
            try {
              const ghProject = await githubCLI.getProject(githubProjectId);
              projectNumber = ghProject.number;
              projectOwner = ghProject.owner.login;
              formatInfo(`   Found: Project #${projectNumber}, Owner: ${projectOwner}`);
            } catch (getProjectError: any) {
              // Fallback: Try to find project in list
              formatInfo('   Trying alternative method to find project...');
              const [repoOwner] = (githubRepo || project.project.githubRepo || '').split('/');
              
              if (repoOwner) {
                try {
                  const projects = await githubCLI.listProjects(repoOwner);
                  const foundProject = projects.find((p: any) => p.id === githubProjectId);
                  
                  if (foundProject) {
                    projectNumber = foundProject.number;
                    projectOwner = foundProject.owner?.login || repoOwner;
                    formatInfo(`   Found: Project #${projectNumber}, Owner: ${projectOwner}`);
                  } else {
                    throw new Error('Project not found in list');
                  }
                } catch (listError: any) {
                  throw new Error(`Both methods failed: ${getProjectError.message}, ${listError.message}`);
                }
              } else {
                throw getProjectError;
              }
            }
          } catch (error: any) {
            formatError(`Failed to fetch project details: ${error.message}`);
            formatInfo('   Continuing without number and owner. You can update them later.');
            formatInfo('   Tip: You can manually set them using the database or update script.');
          }
        }

        // Update project
        const { createProjectDatabase } = await import('../../database/db.js');
        const { ProjectRepository } = await import('../../database/repositories/project.repository.js');
        
        const dbManager = createProjectDatabase(workspacePath);
        await dbManager.initialize();

        try {
          const projectRepo = new ProjectRepository(dbManager);
          
          const updates: any = {
            githubProjectId,
          };
          
          if (projectNumber !== undefined) {
            updates.githubProjectNumber = projectNumber;
          }
          
          if (projectOwner !== undefined) {
            updates.githubProjectOwner = projectOwner;
          }
          
          if (githubRepo && githubRepo !== project.project.githubRepo) {
            updates.githubRepo = githubRepo;
          }

          projectRepo.update(project.project.id, updates);

          formatSuccess('✅ GitHub Project configured successfully!');
          logger.info(`   Project ID: ${githubProjectId}`);
          if (projectNumber) {
            logger.info(`   Project Number: ${projectNumber}`);
          }
          if (projectOwner) {
            logger.info(`   Project Owner: ${projectOwner}`);
          }
          if (githubRepo) {
            logger.info(`   Repository: ${githubRepo}`);
          }
          logger.info(`\n📋 You can now:`);
          logger.info(`   - Sync tasks: npm run cli sync now --workspace ${workspacePath}`);
          logger.info(`   - Add to backlog: npm run cli backlog add --workspace ${workspacePath}`);
        } finally {
          dbManager.close();
        }
      } catch (error: any) {
        formatError(error.message);
        if (error.stack) {
          logger.error(error.stack);
        }
        process.exit(1);
      }
    });
}
