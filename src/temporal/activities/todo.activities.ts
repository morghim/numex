/**
 * Todo Activities
 * Temporal activities for todo operations
 */

import { todoService } from '../../services/todo.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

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

/**
 * Assign todo to agent
 */
export async function assignTodoToAgentActivity(
  workspacePath: string,
  todoId: string,
  agentId: string
): Promise<{ id: string; assignedAgent: string | null }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todo = await todoService.assignTodoToAgent(
      actualWorkspacePath,
      todoId,
      agentId
    );

    if (!todo) {
      throw new Error(`Todo not found: ${todoId}`);
    }

    return {
      id: todo.id,
      assignedAgent: todo.assignedAgent,
    };
  } catch (error: any) {
    throw new Error(`Failed to assign todo to agent: ${error.message}`);
  }
}

/**
 * Get ready todos (pending with all dependencies completed)
 */
export async function getReadyTodosActivity(
  workspacePath: string,
  taskId?: string
): Promise<Array<{ id: string; title: string; priority: string; status: string }>> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todos = await todoService.getReadyTodos(actualWorkspacePath, taskId);

    return todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      priority: todo.priority,
      status: todo.status,
    }));
  } catch (error: any) {
    throw new Error(`Failed to get ready todos: ${error.message}`);
  }
}

/**
 * Check if todo has all dependencies completed
 */
export async function checkTodoDependenciesActivity(
  workspacePath: string,
  todoId: string
): Promise<{ hasAllDependenciesCompleted: boolean; dependencyCount: number }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const dependencies = await todoService.getDependencies(actualWorkspacePath, todoId);
    const hasAllCompleted = await todoService.hasAllDependenciesCompleted(
      actualWorkspacePath,
      todoId
    );

    return {
      hasAllDependenciesCompleted: hasAllCompleted,
      dependencyCount: dependencies.length,
    };
  } catch (error: any) {
    throw new Error(`Failed to check todo dependencies: ${error.message}`);
  }
}

/**
 * Reset stale in_progress todos back to pending.
 * Prevents deadlocks where todos are stuck in in_progress after agent crashes.
 */
export async function resetStaleTodosActivity(
  workspacePath: string,
  taskId?: string,
  staleMinutes: number = 10
): Promise<{ resetCount: number }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const resetCount = await todoService.resetStaleTodos(
      actualWorkspacePath,
      taskId,
      staleMinutes
    );

    return { resetCount };
  } catch (error: any) {
    throw new Error(`Failed to reset stale todos: ${error.message}`);
  }
}

/**
 * Get all todos for a task (any status)
 */
export async function getTodosByTaskActivity(
  workspacePath: string,
  taskId: string
): Promise<Array<{ id: string; title: string; priority: string; status: string }>> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todos = await todoService.getTodosByTask(actualWorkspacePath, taskId);

    return todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      priority: todo.priority,
      status: todo.status,
    }));
  } catch (error: any) {
    throw new Error(`Failed to get todos by task: ${error.message}`);
  }
}
