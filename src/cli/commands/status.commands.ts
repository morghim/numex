import { Command } from 'commander';
import { config } from '../../config/index.js';
import { agentService } from '../../services/agent.service.js';
import { taskService } from '../../services/task.service.js';
import { sessionManager } from '../../services/session-manager.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { projectService } from '../../services/project.service.js';
import { logger } from '../../utils/logger.js';

interface StatusOptions {
  state?: string;
  limit?: string;
}

const defaultWorkspace = (): string => config.workspacePath;

export function registerStatusCommands(program: Command): void {
  const status = program.command('status').description('Show agent/task/session/PR status');

  status
    .command('agents')
    .description('List agents and their state')
    .action(async () => {
      const workspacePath = defaultWorkspace();
      const agents = await agentService.getAgents(workspacePath, false);
      if (!agents.length) {
        logger.info('No agents found.');
        return;
      }
      console.table(
        agents.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          enabled: a.enabled,
          labels: (a.labels || []).join(','),
          patterns: (a.filePatterns || []).join(','),
        }))
      );
    });

  status
    .command('sessions')
    .description('List active sessions and snapshot workspaces')
    .action(async () => {
      await sessionManager.initialize();
      const sessions = await sessionManager.loadSessions();
      const entries = Object.entries(sessions);
      if (!entries.length) {
        logger.info('No sessions recorded.');
        return;
      }
      console.table(
        entries.map(([key, value]) => ({
          issue: key,
          sessionId: value.sessionId,
          snapshot: value.snapshotWorkspacePath || '(none)',
          lastUpdated: value.lastUpdated || value.createdAt,
        }))
      );
    });

  status
    .command('tasks')
    .description('List tasks (optionally filter by state)')
    .option('-s, --state <state>', 'Filter by state (e.g., BACKLOG, IN_PROGRESS)')
    .action(async (opts: StatusOptions) => {
      const workspacePath = defaultWorkspace();
      const state = opts.state ? opts.state.toLowerCase() : undefined;
      const tasks = await taskService.getTasksByProject(workspacePath, state);
      if (!tasks.length) {
        logger.info('No tasks found.');
        return;
      }
      console.table(
        tasks.map((t) => ({
          id: t.id,
          title: t.title,
          state: t.state,
          priority: t.priority,
          agent: t.assignedAgent || (t.agent ? t.agent.name : ''),
          githubIssue: t.githubIssueNumber || '',
        }))
      );
    });

  status
    .command('pr')
    .description('List pull requests (open by default)')
    .option('-s, --state <state>', 'PR state: open|closed|all', 'open')
    .option('-l, --limit <limit>', 'Max PRs to list', '20')
    .action(async (opts: StatusOptions) => {
      const workspacePath = defaultWorkspace();
      const project = await projectService.getProjectByWorkspace(workspacePath);
      const repo = project?.project.githubRepo;
      if (!repo) {
        logger.info('No GitHub repo configured for this workspace.');
        return;
      }
      const state = (opts.state === 'open' || opts.state === 'closed' || opts.state === 'all') 
        ? opts.state 
        : 'open';
      const prs = await githubCLI.listPullRequests(repo, state, parseInt(opts.limit || '20', 10));
      if (!prs.length) {
        logger.info('No PRs found.');
        return;
      }
      console.table(
        prs.map((pr: any) => ({
          number: pr.number,
          title: pr.title,
          draft: pr.isDraft ?? pr.draft ?? false,
          state: pr.state,
          url: pr.url,
        }))
      );
    });

  status
    .command('all')
    .description('Show combined status summary')
    .action(async () => {
      const workspacePath = defaultWorkspace();

      await sessionManager.initialize();
      const sessions = await sessionManager.loadSessions();
      const sessionCount = Object.keys(sessions).length;

      const agents = await agentService.getAgents(workspacePath, false);
      const tasks = await taskService.getTasksByProject(workspacePath);
      const inProgress = tasks.filter((t) => t.state.toLowerCase() === 'in_progress').length;

      let prCount = 0;
      try {
        const project = await projectService.getProjectByWorkspace(workspacePath);
        const repo = project?.project.githubRepo;
        if (repo) {
          const prs = await githubCLI.listPullRequests(repo, 'open', 20);
          prCount = prs.length;
        }
      } catch {
        // ignore PR errors in summary
      }

      logger.info('Status summary');
      logger.info(`Agents: ${agents.length}`);
      logger.info(`Tasks: ${tasks.length} (in_progress: ${inProgress})`);
      logger.info(`Sessions: ${sessionCount}`);
      logger.info(`Open PRs: ${prCount}`);
    });
}
