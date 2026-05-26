/**
 * Plan Completeness: workflow-safe helper for agent-coordination.
 * Ensures all todos are completed; if not, sends one batched prompt to the agent (max iterations).
 */

import { log } from '@temporalio/workflow';

export interface PlanCompletenessParams {
  workspacePath: string;
  agentWorkspacePath: string;
  taskId: string;
  resumeSessionId?: string;
  maxIterations?: number;
}

export interface PlanCompletenessResult {
  allComplete: boolean;
  completedCount: number;
  totalCount: number;
  iterations: number;
}

export type GetTodosByTaskFn = (
  workspacePath: string,
  taskId: string
) => Promise<Array<{ id: string; title: string; status: string; priority: string }>>;

export type CheckTodosCompletionFn = (workspacePath: string, taskId: string) => Promise<boolean>;

export type GetAgentResponseFn = (
  prompt: string,
  workspacePath: string,
  options: {
    resumeSessionId?: string;
    timeout?: number;
    modelStage?: string;
    taskId?: string;
    /** Project workspace path for todo DB; when set, todos are loaded from this path. */
    projectWorkspacePath?: string;
  }
) => Promise<{ text: string } | string>;

export interface PlanCompletenessActivities {
  getTodosByTaskActivity: GetTodosByTaskFn;
  getAgentResponseActivity: GetAgentResponseFn;
  checkTodosCompletionActivity: CheckTodosCompletionFn;
}

const COMPLETENESS_AGENT_TIMEOUT_MS = 10 * 60 * 1000;

export async function ensurePlanCompleteness(
  params: PlanCompletenessParams,
  activities: PlanCompletenessActivities
): Promise<PlanCompletenessResult> {
  const maxIterations = params.maxIterations ?? 2;
  const { workspacePath, agentWorkspacePath, taskId, resumeSessionId } = params;

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const allTodos = await activities.getTodosByTaskActivity(workspacePath, taskId);

    if (allTodos.length === 0) {
      log.info('Plan completeness: no todos, considering complete', { taskId, iteration });
      return {
        allComplete: true,
        completedCount: 0,
        totalCount: 0,
        iterations: iteration,
      };
    }

    const allComplete = await activities.checkTodosCompletionActivity(workspacePath, taskId);
    const completedCount = allTodos.filter((t) => t.status === 'completed').length;
    const totalCount = allTodos.length;

    if (allComplete) {
      log.info('Plan completeness: all todos completed', {
        taskId,
        iteration,
        completedCount,
        totalCount,
      });
      return {
        allComplete: true,
        completedCount,
        totalCount,
        iterations: iteration,
      };
    }

    if (iteration >= maxIterations) {
      log.info('Plan completeness: max iterations reached, returning current state', {
        taskId,
        iteration,
        completedCount,
        totalCount,
      });
      return {
        allComplete: false,
        completedCount,
        totalCount,
        iterations: iteration,
      };
    }

    const pending = allTodos.filter((t) => t.status !== 'completed');
    const list = pending
      .map((t, i) => `${i + 1}. ${t.title} (${t.priority})`)
      .join('\n');

    const prompt = [
      'The following items are still incomplete. Complete ALL of them now.',
      'Use the MCP todo server to mark each as completed when done.',
      '',
      '### Remaining items',
      list,
      '',
      'STRICT RULE: You MUST ONLY edit files inside your workspace.',
    ].join('\n');

    log.info('Plan completeness: sending batch completion prompt to agent', {
      taskId,
      iteration,
      pendingCount: pending.length,
      totalCount,
    });

    try {
      await activities.getAgentResponseActivity(prompt, agentWorkspacePath, {
        resumeSessionId,
        timeout: COMPLETENESS_AGENT_TIMEOUT_MS,
        modelStage: 'coding',
        taskId,
        projectWorkspacePath: workspacePath,
      });
    } catch (agentErr: unknown) {
      log.warn('Plan completeness: agent call failed (non-fatal)', {
        taskId,
        iteration,
        error: (agentErr as Error)?.message,
      });
    }
  }

  const allTodos = await activities.getTodosByTaskActivity(workspacePath, taskId);
  const completedCount = allTodos.filter((t) => t.status === 'completed').length;
  const allComplete = await activities.checkTodosCompletionActivity(workspacePath, taskId);

  return {
    allComplete,
    completedCount,
    totalCount: allTodos.length,
    iterations: maxIterations,
  };
}
