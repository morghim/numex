/**
 * Create issues from plan (Issue #90)
 * Gates on plan validation result; creates GitHub issues (reuse createIssueAndAddToBacklog when project has GitHub Project) and/or uses existing MCP todos from plan items; links to parent issue.
 */

import { logger } from '../../utils/logger.js';
import { config } from '../../config/index.js';
import { container } from '../../container.js';
import { planValidationService } from '../../services/plan-validation.service.js';
import { githubProjectBacklogService } from '../../services/github-project-backlog.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

export interface CreateIssuesFromPlanInput {
  workspacePath: string;
  repo: string;
  parentIssueNumber: number;
}

export interface CreateIssuesFromPlanOutput {
  created: number;
  issueNumbers: number[];
  reason?: string;
}

/**
 * Creates GitHub issues from plan todos when validation is approved.
 * Gate: only runs when getOrSetWithTimeout returns result === 'approved'.
 * Uses todoService.getTodosByTask and github.createIssue; each issue body includes "Parent: #parentIssueNumber".
 */
export async function createIssuesFromPlanActivity(
  input: CreateIssuesFromPlanInput
): Promise<CreateIssuesFromPlanOutput> {
  if (!config.enableCreateIssuesFromPlan) {
    logger.info('🔒 [Activity] Create issues from plan disabled (ENABLE_CREATE_ISSUES_FROM_PLAN=false)');
    return { created: 0, issueNumbers: [], reason: 'disabled' };
  }

  const workspacePath = mapWorkspacePath(input.workspacePath);
  const { projectService, taskService, todoService, github: githubService } = container;
  const { repo, parentIssueNumber } = input;

  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    logger.warn('⚠️ [Activity] Create issues from plan: project not found', { workspacePath });
    return { created: 0, issueNumbers: [], reason: 'project_not_found' };
  }

  const tasks = await taskService.getTasksByProject(workspacePath);
  const task = tasks.find((t) => t.githubIssueNumber === parentIssueNumber);
  if (!task) {
    logger.warn('⚠️ [Activity] Create issues from plan: task not found for issue', { parentIssueNumber });
    return { created: 0, issueNumbers: [], reason: 'task_not_found' };
  }

  const decision = await planValidationService.getOrSetWithTimeout(
    workspacePath,
    project.project.id,
    task.id
  );
  if (!decision) {
    logger.info('🔒 [Activity] Create issues from plan: no validation record or still pending', {
      taskId: task.id,
    });
    return { created: 0, issueNumbers: [], reason: 'no_validation_record_or_pending' };
  }
  if (decision.result !== 'approved') {
    logger.info('🔒 [Activity] Create issues from plan: validation not approved', {
      result: decision.result,
      reason: decision.reason,
    });
    // Issue #90: when skip-create due to timeout, post comment so user knows create-issues was skipped and how to proceed.
    if (decision.result === 'skipped' && decision.fromTimeout) {
      try {
        await githubService.postComment(
          repo,
          parentIssueNumber,
          [
            '⏱️ **Plan validation timed out**',
            '',
            'No approval or rejection was received within the configured time. Create-issues from plan was skipped (`PLAN_VALIDATION_SKIP_IF_TIMEOUT=skip-create`).',
            '',
            'To create issues from the plan, comment `@numrh-saas /approve-plan` on this issue, then run create-issues again (e.g. `npm run cli workflow create-issues-from-plan --repo ' +
              repo +
              ' --issue ' +
              parentIssueNumber +
              '`).',
            '',
            '<!-- numrh-saas:command-run -->',
          ].join('\n')
        );
      } catch (err) {
        logger.warn('Could not post timeout-skip comment (non-fatal)', { error: (err as Error)?.message });
      }
    }
    return { created: 0, issueNumbers: [], reason: decision.result };
  }

  const todos = await todoService.getTodosByTask(workspacePath, task.id);
  if (todos.length === 0) {
    logger.info('📋 [Activity] Create issues from plan: no todos for task', { taskId: task.id });
    return { created: 0, issueNumbers: [] };
  }

  // Issue #90: MCP todos come from existing createTodosFromPlanActivity; GitHub issues only when createGitHubIssuesFromPlan allows (default true when project has githubProjectNumber).
  const projectNumber = project.project.githubProjectNumber ?? null;
  const createGitHub =
    config.createGitHubIssuesFromPlan === true ||
    (config.createGitHubIssuesFromPlan !== false && projectNumber != null);
  if (!createGitHub) {
    logger.info('🔒 [Activity] Create issues from plan: GitHub issues disabled (createGitHubIssuesFromPlan or no githubProjectNumber)', {
      createGitHubIssuesFromPlan: config.createGitHubIssuesFromPlan,
      hasProjectNumber: projectNumber != null,
    });
    return { created: 0, issueNumbers: [], reason: 'github_issues_disabled' };
  }

  const projectOwner = project.project.githubProjectOwner ?? repo.split('/')[0];
  const useBacklog = projectNumber != null;

  // Issue #90 idempotency: list existing issues with this parent link (by title + parent we skip duplicates).
  const existingWithParent = await githubService.listIssuesWithParentLink(repo, parentIssueNumber);
  const existingByTitle = new Map(existingWithParent.map((i) => [i.title.trim().toLowerCase(), i.number]));

  const issueNumbers: number[] = [];
  let createdCount = 0;
  for (const todo of todos) {
    const titleKey = todo.title.trim().toLowerCase();
    const existingNum = existingByTitle.get(titleKey);
    if (existingNum !== undefined) {
      issueNumbers.push(existingNum);
      logger.info('📋 [Activity] Skipped duplicate (existing issue with same title + parent)', {
        todoId: todo.id,
        title: todo.title,
        existingIssueNumber: existingNum,
      });
      continue;
    }

    const body = [
      todo.description || '',
      '',
      `---`,
      `Parent: #${parentIssueNumber}`,
    ]
      .filter(Boolean)
      .join('\n');

    let num: number | undefined;
    if (useBacklog && projectNumber != null) {
      const result = await githubProjectBacklogService.createIssueAndAddToBacklog({
        projectNumber,
        projectOwner,
        issueNumber: 0,
        repo,
        title: todo.title,
        body,
      });
      num = result.success ? result.issueNumber : undefined;
    } else {
      num = await githubService.createIssue(repo, todo.title, body);
    }
    if (num !== undefined) {
      issueNumbers.push(num);
      existingByTitle.set(titleKey, num);
      createdCount += 1;
      logger.info('✅ [Activity] Created issue from plan todo', {
        todoId: todo.id,
        title: todo.title,
        issueNumber: num,
        addedToProject: useBacklog,
      });
    }
  }

  logger.info('✅ [Activity] Create issues from plan completed', {
    taskId: task.id,
    created: createdCount,
    skipped: issueNumbers.length - createdCount,
    issueNumbers,
  });
  return { created: createdCount, issueNumbers };
}
