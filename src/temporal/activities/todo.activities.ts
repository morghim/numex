/**
 * Todo Activities
 * Temporal activities for todo operations
 */

import { todoService } from '../../services/todo.service';
import { mapWorkspacePath } from '../../utils/workspace-path';

/**
 * Create todos from plan text
 */
export async function createTodosFromPlanActivity(
  workspacePath: string,
  taskId: string,
  planText: string
): Promise<{
  count: number;
  todos: Array<{ id: string; title: string; priority: string }>;
}> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todos = await todoService.createTodosFromPlan(
      actualWorkspacePath,
      taskId,
      planText
    );

    return {
      count: todos.length,
      todos: todos.map((todo) => ({
        id: todo.id,
        title: todo.title,
        priority: todo.priority,
      })),
    };
  } catch (error: any) {
    throw new Error(`Failed to create todos from plan: ${error.message}`);
  }
}

/**
 * Get pending todos for a task
 */
export async function getPendingTodosActivity(
  workspacePath: string,
  taskId?: string
): Promise<Array<{ id: string; title: string; priority: string; status: string }>> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todos = await todoService.getPendingTodos(actualWorkspacePath, taskId);

    return todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      priority: todo.priority,
      status: todo.status,
    }));
  } catch (error: any) {
    throw new Error(`Failed to get pending todos: ${error.message}`);
  }
}

/**
 * Update todo status
 */
export async function updateTodoStatusActivity(
  workspacePath: string,
  todoId: string,
  status: 'pending' | 'in_progress' | 'completed' | 'blocked'
): Promise<{ id: string; status: string }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todo = await todoService.updateTodoStatus(
      actualWorkspacePath,
      todoId,
      status
    );

    if (!todo) {
      throw new Error(`Todo not found: ${todoId}`);
    }

    return {
      id: todo.id,
      status: todo.status,
    };
  } catch (error: any) {
    throw new Error(`Failed to update todo status: ${error.message}`);
  }
}

/**
 * Check if all todos are completed
 */
export async function checkTodosCompletionActivity(
  workspacePath: string,
  taskId: string
): Promise<boolean> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await todoService.checkTodosCompletion(actualWorkspacePath, taskId);
  } catch (error: any) {
    throw new Error(`Failed to check todos completion: ${error.message}`);
  }
}
