/**
 * Todo Loop Workflow
 * Monitors and processes todos sequentially until all are completed
 */

import { proxyActivities, log, sleep } from '@temporalio/workflow';
import type * as todoActivities from '../activities/todo.activities';
import type * as agentActivities from '../activities/agent.activities';
import type * as taskActivities from '../activities/task.activities';

const {
  getPendingTodosActivity,
  updateTodoStatusActivity,
  checkTodosCompletionActivity,
} = proxyActivities<typeof todoActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getAgentResponseActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '30 minutes',
  retry: {
    maximumAttempts: 1,
  },
});

const {
  updateTaskStateActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

export interface TodoLoopWorkflowInput {
  workspacePath: string;
  taskId: string;
  maxIterations?: number; // Default: 50
  checkIntervalMs?: number; // Default: 5000 (5 seconds)
}

export interface TodoLoopWorkflowOutput {
  success: boolean;
  completedTodos: number;
  totalTodos: number;
  iterations: number;
  error?: string;
}

/**
 * Todo Loop Workflow
 * Processes todos sequentially until all are completed or max iterations reached
 */
export async function todoLoopWorkflow(
  input: TodoLoopWorkflowInput
): Promise<TodoLoopWorkflowOutput> {
  const maxIterations = input.maxIterations || 50;
  const checkIntervalMs = input.checkIntervalMs || 5000;
  let iterations = 0;
  let completedTodos = 0;
  let totalTodos = 0;

  log.info('🔄 Starting Todo Loop Workflow', {
    workspacePath: input.workspacePath,
    taskId: input.taskId,
    maxIterations,
    checkIntervalMs,
  });

  try {
    while (iterations < maxIterations) {
      iterations++;

      log.info(`🔍 Iteration ${iterations}: Checking for pending todos`, {
        taskId: input.taskId,
        iteration: iterations,
      });

      // Get pending todos
      const pendingTodos = await getPendingTodosActivity(
        input.workspacePath,
        input.taskId
      );

      // Update total todos count (for first iteration)
      if (iterations === 1) {
        totalTodos = pendingTodos.length;
        log.info(`📋 Found ${totalTodos} pending todos`, {
          taskId: input.taskId,
          totalTodos,
        });
      }

      // If no pending todos, check if all are completed
      if (pendingTodos.length === 0) {
        log.info('✅ No pending todos, checking completion status', {
          taskId: input.taskId,
        });

        const allCompleted = await checkTodosCompletionActivity(
          input.workspacePath,
          input.taskId
        );

        if (allCompleted) {
          log.info('🎉 All todos completed!', {
            taskId: input.taskId,
            iterations,
            completedTodos,
            totalTodos,
          });

          // Update task state to TESTING
          await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');
          log.info('✅ Task state updated to TESTING', { taskId: input.taskId });

          return {
            success: true,
            completedTodos,
            totalTodos,
            iterations,
          };
        } else {
          // Wait before checking again
          log.info('⏳ Waiting before next check', {
            taskId: input.taskId,
            checkIntervalMs,
          });
          await sleep(checkIntervalMs);
          continue;
        }
      }

      // Process todos sequentially
      for (const todo of pendingTodos) {
        log.info(`📝 Processing todo: ${todo.title}`, {
          taskId: input.taskId,
          todoId: todo.id,
          priority: todo.priority,
        });

        // Mark todo as in_progress
        await updateTodoStatusActivity(
          input.workspacePath,
          todo.id,
          'in_progress'
        );
        log.info(`🔄 Todo marked as in_progress: ${todo.title}`, {
          todoId: todo.id,
        });

        // Create prompt for agent with todo context
        const todoPrompt = `Complete the following todo:

**Todo**: ${todo.title}
${todo.priority ? `**Priority**: ${todo.priority}` : ''}

Work on this todo item. When you complete it, mark it as completed using the MCP todo server.
If you encounter blockers or dependencies, mark it as blocked and explain why.

Focus on completing this specific todo item.`;

        try {
          // Execute agent with todo-specific prompt
          log.info(`🤖 Executing agent for todo: ${todo.title}`, {
            taskId: input.taskId,
            todoId: todo.id,
          });

          const response = await getAgentResponseActivity(
            todoPrompt,
            input.workspacePath,
            {
              timeout: 10 * 60 * 1000, // 10 minutes per todo
              taskId: input.taskId,
            }
          );

          log.info(`✅ Agent completed for todo: ${todo.title}`, {
            taskId: input.taskId,
            todoId: todo.id,
            responseLength: response?.length || 0,
          });

          // Mark todo as completed
          await updateTodoStatusActivity(
            input.workspacePath,
            todo.id,
            'completed'
          );
          completedTodos++;

          log.info(`✅ Todo completed: ${todo.title}`, {
            taskId: input.taskId,
            todoId: todo.id,
            completedTodos,
            totalTodos,
          });
        } catch (error: any) {
          log.error(`❌ Error processing todo: ${todo.title}`, {
            taskId: input.taskId,
            todoId: todo.id,
            error: error.message,
          });

          // Mark todo as blocked on error
          await updateTodoStatusActivity(
            input.workspacePath,
            todo.id,
            'blocked'
          );

          log.info(`🚫 Todo marked as blocked: ${todo.title}`, {
            taskId: input.taskId,
            todoId: todo.id,
            reason: error.message,
          });
        }

        // Small delay between todos
        await sleep(1000);
      }

      // Wait before next iteration
      log.info('⏳ Waiting before next iteration', {
        taskId: input.taskId,
        checkIntervalMs,
      });
      await sleep(checkIntervalMs);
    }

    // Max iterations reached
    log.warn('⚠️  Max iterations reached', {
      taskId: input.taskId,
      iterations,
      completedTodos,
      totalTodos,
    });

    return {
      success: false,
      completedTodos,
      totalTodos,
      iterations,
      error: 'Max iterations reached',
    };
  } catch (error: any) {
    log.error('❌ Todo loop workflow failed', {
      taskId: input.taskId,
      error: error.message,
      iterations,
    });

    return {
      success: false,
      completedTodos,
      totalTodos,
      iterations,
      error: error.message,
    };
  }
}
