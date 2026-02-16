/**
 * /plan command handler (and /proceed-to-plan — same flow, optional issue label).
 */

import { container } from '../../../container.js';
import { config } from '../../../config/index.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand } from '../../utils/webhook.helpers.js';
import { getPRFilesSummary, getIssueDetailsForPrompt, getPRDetailsForPrompt } from '../../utils/activity-wrappers.js';
import type { CmdContext } from './types.js';

export async function handlePlanCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, command } = ctx;
  const { githubService, commandRunService, taskService, projectService } = {
    githubService: container.github,
    commandRunService: container.commandRunService,
    taskService: container.taskService,
    projectService: container.projectService,
  };

  const extra = stripMentionAndCommand(comment?.body || '');
  const details = isPR
    ? await getPRDetailsForPrompt(repo, issueNum)
    : await getIssueDetailsForPrompt(repo, issueNum);
  const filesSummary = isPR ? await getPRFilesSummary(repo, issueNum) : null;
  const topFiles = filesSummary?.files?.slice(0, 15).map((f) => `- ${f.filename} (+${f.additions} -${f.deletions})`).join('\n') || '';

  const prompt = [
    `Create a practical execution plan for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}.`,
    '', 'Context:', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '',
    details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
    filesSummary ? `Changed files (top):\n${topFiles || '(none)'}` : '',
  ].filter(Boolean).join('\n');

  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    await githubService.postComment(repo, issueNum, `⚠️ **Project not found**\n\nCould not find project for workspace.\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'plan', skipped: true, reason: 'project_not_found' } });
    return;
  }

  const tasks = await taskService.getTasksByProject(workspacePath);
  let task = tasks.find((t) => t.githubIssueNumber === issueNum);
  if (!task) {
    task = await taskService.createTask(workspacePath, {
      projectId: project.project.id, githubIssueNumber: issueNum,
      title: details.title || `${isPR ? 'PR' : 'Issue'} #${issueNum}`,
      description: details.body || '', state: 'BACKLOG', priority: 'MEDIUM',
      filesToModify: [], filesToRead: [], filesToIgnore: [], dependencies: [], blockers: [],
    }, {
      workflowName: 'handleMentionCommandFromIssueComment', activityName: 'direct-call',
      source: 'webhook-server', workspaceSource: 'config.workspacePath',
      additionalInfo: { issueNumber: issueNum, repo, command: '/plan', isPR },
    });
  }

  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { planningWorkflow } = await import('../../../temporal/workflows/planning.workflow.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `plan-${issueNum}-${Date.now()}`;

  const workflowInput = {
    workspacePath, taskId: task.id, githubIssueNumber: issueNum, prompt,
    title: details.title, description: details.body, projectId: project.project.id,
    issueDetails: { title: details.title, body: details.body || '', url: details.url, number: issueNum },
    prDetails: isPR && filesSummary ? {
      files: filesSummary.files?.slice(0, 15).map((f) => ({ filename: f.filename, additions: f.additions, deletions: f.deletions })) || [],
    } : undefined,
    // Issue #90: when enabled, workflow runs create-issues-from-plan after validation (gated on approved; rejected → no issues).
    createIssuesAfterPlan: config.enableCreateIssuesFromPlan,
  };

  logger.info('Starting planning workflow', { workflowId, workspacePath, taskId: task.id, issueNum });

  await temporalClient.workflow.start(planningWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [workflowInput] });
  await githubService.postComment(repo, issueNum,
    `🧭 **Planning started**\n\nWorkflow ID: \`${workflowId}\`\nTask ID: \`${task.id}\`\n\nPlanning workflow is running. The plan and todos will be posted when complete.\n\n<!-- numrh-saas:command-run -->`
  );
  // Issue #90: optional label when /proceed-to-plan is used (e.g. "ready-for-planning")
  if (command === '/proceed-to-plan' && config.proceedToPlanLabel) {
    try {
      await githubService.addIssueLabel(repo, issueNum, config.proceedToPlanLabel);
    } catch (err: unknown) {
      logger.warn('Could not add proceed-to-plan label (non-fatal)', { error: (err as Error)?.message });
    }
  }
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'plan', workflowId, taskId: task.id } });
}
