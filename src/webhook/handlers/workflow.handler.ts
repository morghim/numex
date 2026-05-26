/**
 * Workflow Handler
 * Starts Temporal agent coordination workflow for GitHub issues.
 */

import { container } from '../../container.js';
import { logger } from '../../utils/logger.js';

/**
 * Start Temporal agent coordination workflow for a GitHub issue.
 * Ensures a task exists for the issue, then starts the workflow.
 */
export async function startAgentWorkflowForIssue(
  repo: string,
  issueNum: number,
  issue: Record<string, unknown> | { title?: string; body?: string; number?: number; state?: string; url?: string } | undefined,
  promptOverride?: string,
  triggerCommand?: string,
  providedWorkspacePath?: string
): Promise<string> {
  if (!issue) {
    throw new Error('Issue is required to start agent workflow');
  }
  const issueObj = issue as Record<string, unknown>;
  const { config, taskService, projectService } = {
    config: container.config,
    taskService: container.taskService,
    projectService: container.projectService,
  };

  const candidatePath = providedWorkspacePath || config.workspacePath;
  let project = await projectService.getProjectByWorkspace(candidatePath);
  if (!project) {
    project = await projectService.getProjectByGithubRepo(repo);
  }
  if (!project) {
    throw new Error(`Project not found for workspace ${candidatePath} or repo ${repo}`);
  }
  if (!project.project.githubRepo) {
    throw new Error('GitHub repo not configured for this project');
  }
  const projectWorkspacePath = project.project.workspacePath;

  logger.info('Webhook: startAgentWorkflowForIssue workspace path resolved', {
    providedWorkspacePath,
    candidatePath,
    projectWorkspacePath,
    repo,
  });

  // Find existing task by GitHub issue number
  const tasks = await taskService.getTasksByProject(projectWorkspacePath);
  let task = tasks.find((t) => t.githubIssueNumber === issueNum);

  // Create task if missing
  if (!task) {
    task = await taskService.createTask(projectWorkspacePath, {
      projectId: project.project.id,
      githubIssueNumber: issueNum,
      title: (issueObj.title as string) || `Issue #${issueNum}`,
      description: (issueObj.body as string) || '',
      state: 'BACKLOG',
      priority: 'MEDIUM',
      filesToModify: [],
      filesToRead: [],
      filesToIgnore: [],
      dependencies: [],
      blockers: [],
    }, {
      workflowName: 'startAgentWorkflowForIssue',
      activityName: 'direct-call',
      source: 'webhook-server',
      workspaceSource: providedWorkspacePath ? 'function-parameter' : (candidatePath === projectWorkspacePath ? 'config.workspacePath' : 'getProjectByGithubRepo'),
      additionalInfo: { issueNumber: issueNum, repo, triggerCommand },
    });
  }

  const { createTemporalClient } = await import('../../temporal/client.js');
  const { agentCoordinationWorkflow } = await import('../../temporal/workflows/index.js');
  const { getTemporalConfig, getTemporalTimeoutConfig } = await import('../../config/temporal.config.js');
  const { getWorkspaceAutomationConfig } = await import('../automation/workspace-config.js');

  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const temporalTimeouts = getTemporalTimeoutConfig();
  const workflowId = `issue-${issueNum}-${Date.now()}`;

  const prompt =
    typeof promptOverride === 'string' && promptOverride.trim().length > 0
      ? promptOverride.trim()
      : (issueObj.body as string) || (issueObj.title as string) || `Issue #${issueNum}`;

  logger.info('🚀 [WorkflowHandler] Starting agentCoordinationWorkflow via Temporal', {
    workflowId,
    taskId: task.id,
    workspacePath: projectWorkspacePath,
    triggerCommand,
    repo,
    issueNum,
  });

  const workspaceAutomation = await getWorkspaceAutomationConfig(projectWorkspacePath);
  const verifyViaAgent = workspaceAutomation.verifyViaAgent === true || config.verifyViaAgent === true;

  await temporalClient.workflow.start(agentCoordinationWorkflow, {
    taskQueue: temporalCfg.taskQueue,
    workflowId,
    args: [
      {
        subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
        enableSubagents: process.env.ENABLE_SUBAGENTS === 'true',
        workspacePath: projectWorkspacePath,
        taskId: task.id,
        prompt,
        triggerCommand,
        agentActivityTimeoutMs: temporalTimeouts.agentActivityTimeoutMs,
        agentProcessTimeoutMs: temporalTimeouts.agentProcessTimeoutMs,
        buildTimeoutMs: temporalTimeouts.verifyBuildTimeoutMs,
        lintTimeoutMs: temporalTimeouts.verifyLintTimeoutMs,
        verifyViaAgent,
      },
    ],
  });

  logger.info('Todo loop workflow will be started from agent coordination workflow after PR creation');

  return workflowId;
}
