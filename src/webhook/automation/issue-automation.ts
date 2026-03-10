/**
 * Issue automation: auto-planning on issue opened or labeled.
 * Used by issues webhook handler when autoPlanOnIssueOpen or autoPlanOnLabel is enabled.
 */

import { logger } from '../../utils/logger.js';
import { getWorkspaceAutomationConfig } from './workspace-config.js';
import { config } from '../../config/index.js';
import { container } from '../../container.js';

const PLAN_COOLDOWN_MS = 60_000; // 1 min per issue to avoid duplicate starts
const lastPlanStartByKey = new Map<string, number>();
const MAX_COOLDOWN_ENTRIES = 500;

function getPlanCooldownKey(repo: string, issueNum: number): string {
  return `auto-plan-${repo.replace(/\//g, '-')}-${issueNum}`;
}

export interface IssuePayload {
  title?: string;
  body?: string;
  number?: number;
  labels?: Array<{ name?: string }>;
}

/**
 * Start planning workflow for an issue (same flow as /plan command, without comment/commandKey).
 * Returns true if started, false if skipped or error (logged).
 */
export async function maybeStartAutoPlanning(
  repo: string,
  issueNum: number,
  issue: IssuePayload,
  workspacePath: string | undefined
): Promise<boolean> {
  if (!workspacePath?.trim()) return false;

  const automationConfig = await getWorkspaceAutomationConfig(workspacePath);
  if (!automationConfig.autoPlanOnIssueOpen) return false;

  const key = getPlanCooldownKey(repo, issueNum);
  const now = Date.now();
  const last = lastPlanStartByKey.get(key);
  if (last !== undefined && now - last < PLAN_COOLDOWN_MS) {
    logger.info('Auto plan skipped (cooldown)', { repo, issueNum });
    return false;
  }
  if (lastPlanStartByKey.size >= MAX_COOLDOWN_ENTRIES) {
    lastPlanStartByKey.clear();
  }
  lastPlanStartByKey.set(key, now);

  const projectService = container.projectService;
  const taskService = container.taskService;
  const githubService = container.github;

  try {
    const project = await projectService.getProjectByWorkspace(workspacePath);
    if (!project) {
      logger.info('Auto plan skipped: no project for workspace', { repo, workspacePath });
      return false;
    }

    const title = issue.title ?? `Issue #${issueNum}`;
    const body = issue.body ?? '';
    const prompt = [
      `Create a practical execution plan for Issue #${issueNum}.`,
      '',
      'Context:',
      `Title: ${title}`,
      body ? `Description:\n${body}` : 'Description: (empty)',
    ]
      .filter(Boolean)
      .join('\n');

    let task = (await taskService.getTasksByProject(workspacePath)).find((t) => t.githubIssueNumber === issueNum);
    if (!task) {
      task = await taskService.createTask(workspacePath, {
        projectId: project.project.id,
        githubIssueNumber: issueNum,
        title,
        description: body,
        state: 'BACKLOG',
        priority: 'MEDIUM',
        filesToModify: [],
        filesToRead: [],
        filesToIgnore: [],
        dependencies: [],
        blockers: [],
      }, {
        workflowName: 'maybeStartAutoPlanning',
        activityName: 'direct-call',
        source: 'webhook-server',
        workspaceSource: 'function-parameter',
        additionalInfo: { issueNumber: issueNum, repo, trigger: 'autoPlanOnIssueOpen' },
      });
    }

    const { planningWorkflow } = await import('../../temporal/workflows/planning.workflow.js');
    const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../temporal/start-workflow.js');
    const workflowId = makeWorkflowId('plan', issueNum);

    await startTemporalWorkflow({
      workflow: planningWorkflow,
      workflowId,
      args: [{
        workspacePath,
        taskId: task.id,
        githubIssueNumber: issueNum,
        prompt,
        title,
        description: body,
        projectId: project.project.id,
        issueDetails: { title, body, number: issueNum },
        createIssuesAfterPlan: config.enableCreateIssuesFromPlan,
      }],
    });

    await githubService.postComment(
      repo,
      issueNum,
      `🧭 **Auto-planning started**\n\nWorkflow ID: \`${workflowId}\`\nTask ID: \`${task.id}\`\n\nPlanning workflow is running. The plan and todos will be posted when complete.\n\n<!-- numrh-saas:command-run -->`
    );
    logger.info('Auto planning started', { repo, issueNum, workflowId });
    return true;
  } catch (err) {
    logger.error('Auto planning start failed', {
      repo,
      issueNum,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Returns true if the given label name should trigger auto-planning per config.
 * If autoPlanOnLabel is set, only those labels trigger; otherwise none (agent workflow uses ready/agent:ready separately).
 */
export function isAutoPlanLabel(
  labelName: string,
  automationConfig: { autoPlanOnLabel?: string[] }
): boolean {
  const names = automationConfig.autoPlanOnLabel;
  if (!names?.length) return false;
  const lower = (labelName ?? '').trim().toLowerCase();
  return names.some((n) => n.toLowerCase() === lower);
}
