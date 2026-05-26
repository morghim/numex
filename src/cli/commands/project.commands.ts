/**
 * Project CLI Commands
 */

import { Command } from 'commander';
import { projectService } from '../../services/project.service.js';
import type { GitHubProject } from '../../services/github-cli.service.js';
import { parseAutomationConfigFromObject } from '../../webhook/automation/workspace-config.js';
import { formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { validateProjectName, validateGitHubRepo } from '../utils/validators.js';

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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
    .action(async (name, githubRepo, workspacePath, _options) => {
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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
        console.log(`GitHub Project ID: ${project.project.githubProjectId || 'Not configured'}`);
        console.log(`Workspace: ${project.project.workspacePath}`);
        console.log(`Database: ${project.project.databasePath}`);
        console.log(`Agents: ${project.agents.length}`);
        console.log(`Created: ${project.project.createdAt}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
        console.log(`Project: ${project.project.name}`);
        console.log(`Current GitHub Repo: ${project.project.githubRepo || 'Not set'}`);
        console.log(`Current GitHub Project ID: ${project.project.githubProjectId || 'Not configured'}\n`);

        // Get GitHub Project ID
        let githubProjectId = options.projectId;
        const githubRepo = options.repo || project.project.githubRepo;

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
                choices: projects.map((p: GitHubProject) => ({
                  name: `${p.title} (#${p.number})`,
                  value: p.id,
                })),
              },
            ]);

            githubProjectId = selectedProject;
          } catch (error: unknown) {
            formatError(`Failed to fetch projects: ${error instanceof Error ? error.message : String(error)}`);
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
            } catch (getProjectError: unknown) {
              // Fallback: Try to find project in list
              formatInfo('   Trying alternative method to find project...');
              const [repoOwner] = (githubRepo || project.project.githubRepo || '').split('/');
              
              if (repoOwner) {
                try {
                  const projects = await githubCLI.listProjects(repoOwner);
                  const foundProject = projects.find((p: GitHubProject) => p.id === githubProjectId);
                  
                  if (foundProject) {
                    projectNumber = foundProject.number;
                    projectOwner = foundProject.owner?.login || repoOwner;
                    formatInfo(`   Found: Project #${projectNumber}, Owner: ${projectOwner}`);
                  } else {
                    const err = new Error('Project not found in list');
                    (err as Error & { cause?: unknown }).cause = getProjectError;
                    throw err;
                  }
                } catch (listError: unknown) {
                  const ge = getProjectError instanceof Error ? getProjectError.message : String(getProjectError);
                  const le = listError instanceof Error ? listError.message : String(listError);
                  const err = new Error(`Both methods failed: ${ge}, ${le}`);
                  (err as Error & { cause?: unknown }).cause = listError;
                  throw err;
                }
              } else {
                throw getProjectError;
              }
            }
          } catch (error: unknown) {
            formatError(`Failed to fetch project details: ${error instanceof Error ? error.message : String(error)}`);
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
          
          const updates: Record<string, unknown> = {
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
          console.log(`   Project ID: ${githubProjectId}`);
          if (projectNumber) {
            console.log(`   Project Number: ${projectNumber}`);
          }
          if (projectOwner) {
            console.log(`   Project Owner: ${projectOwner}`);
          }
          if (githubRepo) {
            console.log(`   Repository: ${githubRepo}`);
          }
          console.log(`\n📋 You can now:`);
          console.log(`   - Sync tasks: npm run cli sync now --workspace ${workspacePath}`);
          console.log(`   - Add to backlog: npm run cli backlog add --workspace ${workspacePath}`);
        } finally {
          dbManager.close();
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        if (error instanceof Error && error.stack) {
          console.error(error.stack);
        }
        process.exit(1);
      }
    });

  // Automation (per-workspace: action-failure-to-issue)
  const automationCmd = projectCmd
    .command('automation')
    .description('Enable or disable webhook automations for this workspace (e.g. create issue on Actions failure)');

  automationCmd
    .command('show')
    .description('Show current automation settings for the workspace')
    .option('--workspace <path>', 'Workspace path')
    .action(async (options) => {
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

        let parsed: ReturnType<typeof parseAutomationConfigFromObject>;
        if (project.project.config) {
          try {
            parsed = parseAutomationConfigFromObject(JSON.parse(project.project.config));
          } catch {
            parsed = parseAutomationConfigFromObject(null);
          }
        } else {
          parsed = parseAutomationConfigFromObject(null);
        }

        formatSection('Automation (webhook)');
        console.log(`  action-failure-to-issue: ${parsed.actionFailureToIssue ? 'on' : 'off'}`);
        console.log(`  auto-review-on-pr: ${parsed.autoReviewOnPR ? 'on' : 'off'}`);
        console.log(`  security-scan-on-pr: ${parsed.securityScanOnPR ? 'on' : 'off'}`);
        console.log(`  dependency-audit-on-pr: ${parsed.dependencyAuditOnPR ? 'on' : 'off'}`);
        console.log('');
        formatInfo('To change: project automation <name> on|off [--workspace <path>]');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  automationCmd
    .command('action-failure-to-issue <state>')
    .description('Turn action-failure-to-issue automation on or off (create GitHub issue when Actions run fails)')
    .option('--workspace <path>', 'Workspace path')
    .action(async (state, options) => {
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

        const enable = state === 'on' || state === 'enable' || state === 'true';
        const disable = state === 'off' || state === 'disable' || state === 'false';
        if (!enable && !disable) {
          formatError('Use on|off (or enable|disable). Example: project automation action-failure-to-issue on');
          process.exit(1);
        }

        let currentConfig: Record<string, unknown>;
        try {
          currentConfig = project.project.config
            ? (JSON.parse(project.project.config) as Record<string, unknown>)
            : {};
        } catch {
          currentConfig = {};
        }
        const automations = (currentConfig.automations as Record<string, unknown>) || {};
        automations.actionFailureToIssue = enable;
        currentConfig.automations = automations;

        const { createProjectDatabase } = await import('../../database/db.js');
        const { ProjectRepository } = await import('../../database/repositories/project.repository.js');

        const dbManager = createProjectDatabase(workspacePath);
        await dbManager.initialize();

        try {
          const projectRepo = new ProjectRepository(dbManager);
          projectRepo.update(project.project.id, { config: JSON.stringify(currentConfig) });

          formatSuccess(enable ? '✅ action-failure-to-issue automation enabled' : '✅ action-failure-to-issue automation disabled');
          console.log(`  Workspace: ${workspacePath}`);
        } finally {
          dbManager.close();
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  automationCmd
    .command('auto-review-on-pr <state>')
    .description('Turn auto-review-on-pr automation on or off (run PR review when PR is opened/synced)')
    .option('--workspace <path>', 'Workspace path')
    .action(async (state, options) => {
      const enable = state === 'on' || state === 'enable' || state === 'true';
      const disable = state === 'off' || state === 'disable' || state === 'false';
      if (!enable && !disable) {
        formatError('Use on|off. Example: project automation auto-review-on-pr on');
        process.exit(1);
      }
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
        let currentConfig: Record<string, unknown>;
        try {
          currentConfig = project.project.config ? (JSON.parse(project.project.config) as Record<string, unknown>) : {};
        } catch {
          currentConfig = {};
        }
        const automations = (currentConfig.automations as Record<string, unknown>) || {};
        automations.autoReviewOnPR = enable;
        currentConfig.automations = automations;
        const { createProjectDatabase } = await import('../../database/db.js');
        const { ProjectRepository } = await import('../../database/repositories/project.repository.js');
        const dbManager = createProjectDatabase(workspacePath);
        await dbManager.initialize();
        try {
          const projectRepo = new ProjectRepository(dbManager);
          projectRepo.update(project.project.id, { config: JSON.stringify(currentConfig) });
          formatSuccess(enable ? '✅ auto-review-on-pr enabled' : '✅ auto-review-on-pr disabled');
        } finally {
          dbManager.close();
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  automationCmd
    .command('security-scan <state>')
    .description('Turn security-scan-on-pr automation on or off (SAST + SCA + secrets on PR open/sync)')
    .option('--workspace <path>', 'Workspace path')
    .action(async (state, options) => {
      const enable = state === 'on' || state === 'enable' || state === 'true';
      const disable = state === 'off' || state === 'disable' || state === 'false';
      if (!enable && !disable) {
        formatError('Use on|off. Example: project automation security-scan on');
        process.exit(1);
      }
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
        let currentConfig: Record<string, unknown>;
        try {
          currentConfig = project.project.config ? (JSON.parse(project.project.config) as Record<string, unknown>) : {};
        } catch {
          currentConfig = {};
        }
        const automations = (currentConfig.automations as Record<string, unknown>) || {};
        automations.securityScanOnPR = enable;
        currentConfig.automations = automations;
        const { createProjectDatabase } = await import('../../database/db.js');
        const { ProjectRepository } = await import('../../database/repositories/project.repository.js');
        const dbManager = createProjectDatabase(workspacePath);
        await dbManager.initialize();
        try {
          const projectRepo = new ProjectRepository(dbManager);
          projectRepo.update(project.project.id, { config: JSON.stringify(currentConfig) });
          formatSuccess(enable ? '✅ security-scan-on-pr enabled' : '✅ security-scan-on-pr disabled');
        } finally {
          dbManager.close();
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  automationCmd
    .command('dependency-audit <state>')
    .description('Turn dependency-audit-on-pr automation on or off (npm/pnpm/yarn audit on PR open/sync)')
    .option('--workspace <path>', 'Workspace path')
    .action(async (state, options) => {
      const enable = state === 'on' || state === 'enable' || state === 'true';
      const disable = state === 'off' || state === 'disable' || state === 'false';
      if (!enable && !disable) {
        formatError('Use on|off. Example: project automation dependency-audit on');
        process.exit(1);
      }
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
        let currentConfig: Record<string, unknown>;
        try {
          currentConfig = project.project.config ? (JSON.parse(project.project.config) as Record<string, unknown>) : {};
        } catch {
          currentConfig = {};
        }
        const automations = (currentConfig.automations as Record<string, unknown>) || {};
        automations.dependencyAuditOnPR = enable;
        currentConfig.automations = automations;
        const { createProjectDatabase } = await import('../../database/db.js');
        const { ProjectRepository } = await import('../../database/repositories/project.repository.js');
        const dbManager = createProjectDatabase(workspacePath);
        await dbManager.initialize();
        try {
          const projectRepo = new ProjectRepository(dbManager);
          projectRepo.update(project.project.id, { config: JSON.stringify(currentConfig) });
          formatSuccess(enable ? '✅ dependency-audit-on-pr enabled' : '✅ dependency-audit-on-pr disabled');
        } finally {
          dbManager.close();
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
