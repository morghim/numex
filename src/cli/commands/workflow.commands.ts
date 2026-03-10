/**
 * Workflow CLI Commands
 * Includes discovery-to-execution: start planning workflow from CLI (same as /proceed-to-plan).
 */

import { Command } from 'commander';
import * as path from 'path';
import { formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { createTemporalClient } from '../../temporal/client.js';
import { taskSchedulerWorkflow } from '../../temporal/workflows/task-scheduler.workflow.js';
import { planningWorkflow } from '../../temporal/workflows/planning.workflow.js';
import { getTemporalConfig } from '../../config/temporal.config.js';
import { config } from '../../config/index.js';
import { selectProject, listAllWorkspacePaths } from '../utils/prompts.js';
import { container } from '../../container.js';
import { getIssueDetailsForPrompt } from '../../webhook/utils/activity-wrappers.js';
import { createIssuesFromPlanActivity } from '../../temporal/activities/create-issues-from-plan.activities.js';
import { runDiscussionForIssue } from '../../services/discussion-runner.service.js';

export function registerWorkflowCommands(program: Command) {
  const workflowCmd = program
    .command('workflow')
    .description('Manage Temporal workflows')
    .alias('wf');

  // List workflows
  workflowCmd
    .command('list')
    .description('List workflows')
    .alias('ls')
    .option('--status <status>', 'Filter by status')
    .action(async (_options) => {
      try {
        const _client = await createTemporalClient();
        // Note: Temporal client doesn't have a direct list method
        // This would require using the gRPC API or Temporal UI
        formatInfo('Workflow listing');
        formatInfo('View workflows at: http://localhost:8080');
        formatInfo('Or use Temporal CLI: tctl workflow list');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Workflow status
  workflowCmd
    .command('status')
    .description('Show workflow status')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();
        const handle = client.workflow.getHandle(workflowId);
        const description = await handle.describe();
        const desc = description as { workflowType?: { name?: string } | string };
        const typeName = typeof desc.workflowType === 'object' ? desc.workflowType?.name : desc.workflowType;

        formatSection('Workflow Status');
        console.log(`ID: ${description.workflowId}`);
        console.log(`Type: ${typeName || 'Unknown'}`);
        console.log(`Status: ${description.status?.name || description.status || 'Unknown'}`);
        console.log(`Start Time: ${description.startTime || 'Unknown'}`);
        if (description.closeTime) {
          console.log(`Close Time: ${description.closeTime}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Cancel workflow
  workflowCmd
    .command('cancel')
    .description('Cancel a workflow')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();
        const handle = client.workflow.getHandle(workflowId);
        await handle.cancel();

        formatSuccess(`Workflow ${workflowId} cancelled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Retry workflow
  workflowCmd
    .command('retry')
    .description('Retry a failed workflow')
    .argument('<workflow-id>', 'Workflow ID')
    .action(async (_workflowId) => {
      try {
        formatInfo('Workflow retry');
        formatInfo('Use Temporal UI or CLI to retry workflows');
        formatInfo('Temporal UI: http://localhost:8080');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Discovery-to-execution: start planning workflow (same flow as /proceed-to-plan in webhook)
  workflowCmd
    .command('discovery')
    .description(
      'Start discovery-to-execution: run planning workflow for a repo/issue (same as @numrh-saas /proceed-to-plan). Creates or finds task, then starts planning workflow.'
    )
    .requiredOption('--repo <owner/repo>', 'GitHub repo (e.g. owner/repo)')
    .requiredOption('--issue <number>', 'GitHub issue number', (v) => parseInt(v, 10))
    .option('--workspace <path>', 'Workspace path (default: select or config.workspacePath)')
    .action(async (options: { repo: string; issue: number; workspace?: string }) => {
      try {
        const workspacePath = options.workspace || (await selectProject()) || undefined;
        if (!workspacePath) {
          formatError('No workspace. Use --workspace <path> or set WORKSPACE_PATH.');
          process.exit(1);
        }

        const { projectService, taskService } = container;
        const repo = options.repo.trim();
        const issueNum = options.issue;
        if (isNaN(issueNum) || issueNum < 1) {
          formatError('--issue must be a positive number');
          process.exit(1);
        }

        formatSection('Discovery (planning workflow)');
        formatInfo(`Repo: ${repo}, Issue: #${issueNum}, Workspace: ${workspacePath}`);

        const details = await getIssueDetailsForPrompt(repo, issueNum);
        const prompt = [
          `Create a practical execution plan for Issue #${issueNum}.`,
          '',
          'Context:',
          `Title: ${details.title}`,
          details.url ? `URL: ${details.url}` : '',
          details.body ? `Description:\n${details.body}` : 'Description: (empty)',
        ]
          .filter(Boolean)
          .join('\n');

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found for workspace. Run from a project directory or set --workspace.');
          process.exit(1);
        }

        const tasks = await taskService.getTasksByProject(workspacePath);
        let task = tasks.find((t) => t.githubIssueNumber === issueNum);
        if (!task) {
          task = await taskService.createTask(
            workspacePath,
            {
              projectId: project.project.id,
              githubIssueNumber: issueNum,
              title: details.title || `Issue #${issueNum}`,
              description: details.body || '',
              state: 'BACKLOG',
              priority: 'MEDIUM',
              filesToModify: [],
              filesToRead: [],
              filesToIgnore: [],
              dependencies: [],
              blockers: [],
            },
            {
              workflowName: 'cli-workflow-discovery',
              activityName: 'discovery',
              source: 'cli',
              workspaceSource: options.workspace ? 'cli-option' : 'config.workspacePath',
              additionalInfo: { issueNumber: issueNum, repo },
            }
          );
        }

        const client = await createTemporalClient();
        const temporalCfg = getTemporalConfig();
        const workflowId = `plan-${issueNum}-${Date.now()}`;
        const workflowInput = {
          workspacePath,
          taskId: task.id,
          githubIssueNumber: issueNum,
          prompt,
          title: details.title,
          description: details.body ?? '',
          projectId: project.project.id,
          issueDetails: {
            title: details.title,
            body: details.body ?? '',
            url: details.url,
            number: issueNum,
          },
          // Issue #90: same as webhook — run create-issues-from-plan when enabled (gated on validation approval).
          createIssuesAfterPlan: config.enableCreateIssuesFromPlan,
        };

        await client.workflow.start(planningWorkflow, {
          taskQueue: temporalCfg.taskQueue,
          workflowId,
          args: [workflowInput],
        });

        formatSuccess('Planning workflow started.');
        console.log(`   Workflow ID: ${workflowId}`);
        console.log(`   Task ID: ${task.id}`);
        console.log(`   Monitor: npm run cli workflow status ${workflowId}`);
        console.log(`   After plan completes (and validation approved): npm run cli workflow create-issues-from-plan --repo ${repo} --issue ${issueNum}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Run agent-led discussion for an epic/issue (CLI-only; posts result to issue unless --no-post)
  workflowCmd
    .command('discuss')
    .description(
      'Run agent-led discussion for an epic/issue. Fetches issue context, runs the discussion agent(s), and prints the result. Repo is derived from workspace project when not given.'
    )
    .option('--repo <owner/repo>', 'GitHub repo (optional if workspace has a project with githubRepo)')
    .requiredOption('--issue <number>', 'GitHub issue number', (v) => parseInt(v, 10))
    .option('--workspace <path>', 'Workspace path (default: select or config.workspacePath)')
    .option('--multi-agent', 'Use multiple role-based agents (e.g. planner, reviewer) for discussion')
    .option('--post-final', 'Post only the final discussion summary (default). Use --no-post-final to post each agent turn as a separate comment')
    .option('--no-post-final', 'In multi-agent mode, post each agent turn as a separate comment')
    .option('--no-post', 'Do not post any discussion result to the issue')
    .action(async (options: { repo?: string; issue: number; workspace?: string; post?: boolean; multiAgent?: boolean; postFinal?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject()) || undefined;
        if (!workspacePath) {
          formatError('No workspace. Use --workspace <path> or set WORKSPACE_PATH.');
          process.exit(1);
        }

        let repo = options.repo?.trim();
        if (!repo) {
          const project = await container.projectService.getProjectByWorkspace(workspacePath);
          repo = project?.project.githubRepo ?? undefined;
        }
        if (!repo) {
          formatError('Repo unknown. Use --repo <owner/repo> or use a workspace whose project has GitHub repo configured.');
          process.exit(1);
        }

        const issueNum = options.issue;
        if (isNaN(issueNum) || issueNum < 1) {
          formatError('--issue must be a positive number');
          process.exit(1);
        }

        const multiAgent = options.multiAgent === true;
        const postOnlyFinal = options.postFinal !== false;

        formatSection(multiAgent ? 'Discussion (multi-agent)' : 'Discussion (agent-led)');
        formatInfo(`Repo: ${repo}, Issue: #${issueNum}, Workspace: ${workspacePath}`);

        const result = await runDiscussionForIssue({
          repo,
          issueNumber: issueNum,
          workspacePath,
          multiAgent,
          postOnlyFinal,
        });

        if (!result.success) {
          formatError(result.error ?? 'Discussion failed');
          process.exit(1);
        }

        const markdown = result.discussionMarkdown ?? '';
        console.log('\n--- Discussion result ---\n');
        console.log(markdown);
        console.log('\n--- End ---\n');

        const shouldPost = options.post !== false;
        if (!shouldPost) {
          formatInfo('Skipped posting (--no-post).');
        } else if (markdown) {
          if (postOnlyFinal || !result.agentTurns?.length) {
            const comment = `**Agent-led discussion** (CLI)${multiAgent ? ' — final summary' : ''}\n\n${markdown}`;
            await container.github.postComment(repo, issueNum, comment);
            formatSuccess('Discussion result posted to issue.');
          } else {
            for (let i = 0; i < (result.agentTurns?.length ?? 0); i++) {
              const turn = result.agentTurns![i];
              await container.github.postComment(repo, issueNum, `**Discussion turn ${i + 1}**\n\n${turn}`);
            }
            formatSuccess(`Posted ${result.agentTurns!.length} discussion turn(s) to issue.`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Create GitHub issues from plan (gated on validation approval)
  workflowCmd
    .command('create-issues-from-plan')
    .description(
      'Create GitHub issues from plan todos (Issue #90). Runs only when plan validation is approved (or timeout/skip approves). Use after planning workflow has run and validation is set.'
    )
    .requiredOption('--repo <owner/repo>', 'GitHub repo (e.g. owner/repo)')
    .requiredOption('--issue <number>', 'Parent GitHub issue number', (v) => parseInt(v, 10))
    .option('--workspace <path>', 'Workspace path (default: select or config.workspacePath)')
    .action(async (options: { repo: string; issue: number; workspace?: string }) => {
      try {
        const workspacePath = options.workspace || (await selectProject()) || undefined;
        if (!workspacePath) {
          formatError('No workspace. Use --workspace <path> or set WORKSPACE_PATH.');
          process.exit(1);
        }

        const repo = options.repo.trim();
        const issueNum = options.issue;
        if (isNaN(issueNum) || issueNum < 1) {
          formatError('--issue must be a positive number');
          process.exit(1);
        }

        formatSection('Create issues from plan');
        formatInfo(`Repo: ${repo}, Parent issue: #${issueNum}, Workspace: ${workspacePath}`);

        const result = await createIssuesFromPlanActivity({
          workspacePath,
          repo,
          parentIssueNumber: issueNum,
        });

        if (result.created === 0) {
          if (result.reason) {
            formatInfo(`Skipped: ${result.reason}`);
          } else {
            formatInfo('No issues created (no todos or disabled).');
          }
        } else {
          formatSuccess(`Created ${result.created} issue(s): #${result.issueNumbers.join(', #')}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Start task scheduler (pull-based scheduling)
  workflowCmd
    .command('scheduler:start')
    .description('Start pull-based task scheduler workflow')
    .alias('schedule:start')
    .option('--workspace <path>', 'Workspace path (ignored when --all is set)')
    .option('--all', 'Start a scheduler for every discovered workspace')
    .option('--poll-interval <seconds>', 'Poll interval in seconds', '30')
    .option('--max-concurrent <number>', 'Max concurrent tasks', '5')
    .action(async (options) => {
      try {
        const pollInterval = parseInt(options.pollInterval || '30', 10);
        const maxConcurrent = parseInt(options.maxConcurrent || '5', 10);

        let workspacePaths: string[];

        if (options.all) {
          workspacePaths = await listAllWorkspacePaths();
          if (workspacePaths.length === 0) {
            formatError('No workspaces found. Please run: npm run init');
            process.exit(1);
          }
        } else {
          const workspacePath = options.workspace || (await selectProject());
          if (!workspacePath) {
            formatError('No project selected');
            process.exit(1);
          }
          workspacePaths = [workspacePath];
        }

        formatSection('Starting Task Scheduler');
        formatInfo(`Workspaces: ${workspacePaths.length}`);
        formatInfo(`Poll Interval: ${pollInterval}s`);
        formatInfo(`Max Concurrent: ${maxConcurrent}`);

        const client = await createTemporalClient();
        const temporalConfig = getTemporalConfig();
        const started: { workflowId: string; workspacePath: string }[] = [];
        const baseId = `task-scheduler-${Date.now()}`;

        for (let i = 0; i < workspacePaths.length; i++) {
          const workspacePath = workspacePaths[i];
          const workflowId = workspacePaths.length > 1 ? `${baseId}-${i}-${path.basename(workspacePath)}` : baseId;
          const sanitized = workflowId.replace(/[^a-zA-Z0-9_.-]/g, '_');

          const handle = await client.workflow.start(taskSchedulerWorkflow, {
            taskQueue: temporalConfig.taskQueue,
            workflowId: sanitized,
            args: [
              {
                workspacePath,
                pollIntervalSeconds: pollInterval,
                maxConcurrentTasks: maxConcurrent,
                enabled: true,
              },
            ],
          });
          started.push({ workflowId: handle.workflowId, workspacePath });
        }

        formatSuccess(`✅ Task Scheduler started for ${started.length} workspace(s)!`);
        for (const { workflowId, workspacePath } of started) {
          console.log(`   ${workflowId}  →  ${workspacePath}`);
        }
        console.log(`\n📊 Monitor:`);
        console.log(`   Temporal UI: http://localhost:8080`);
        console.log(`   CLI: npm run cli workflow status <workflow-id>`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Stop task scheduler
  workflowCmd
    .command('scheduler:stop')
    .description('Stop task scheduler workflow')
    .alias('schedule:stop')
    .argument('[workflow-id]', 'Scheduler workflow ID (optional, will find if not provided)')
    .action(async (workflowId) => {
      try {
        const client = await createTemporalClient();

        if (!workflowId) {
          formatInfo('Finding scheduler workflow...');
          // In production, you might want to query for running scheduler workflows
          formatInfo('Please provide workflow ID or use Temporal UI to find and cancel it');
          formatInfo('Temporal UI: http://localhost:8080');
          return;
        }

        const handle = client.workflow.getHandle(workflowId);
        await handle.cancel();

        formatSuccess(`✅ Scheduler workflow ${workflowId} cancelled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
