/**
 * Advanced Todo Activities
 * Activities for parallel processing, visualization, and dynamic creation
 */

import { todoParallelService } from '../../services/todo-parallel.service.js';
import { todoVisualizationService } from '../../services/todo-visualization.service.js';
import { todoService } from '../../services/todo.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Group todos into independent sets for parallel processing
 */
export async function groupIndependentTodosActivity(
  workspacePath: string,
  taskId: string
): Promise<Array<{
  todos: Array<{ id: string; title: string; priority: string }>;
  canProcessInParallel: boolean;
  reason: string;
}>> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const groups = await todoParallelService.groupIndependentTodos(
      actualWorkspacePath,
      taskId
    );

    return groups.map((group) => ({
      todos: group.todos.map((todo) => ({
        id: todo.id,
        title: todo.title,
        priority: todo.priority,
      })),
      canProcessInParallel: group.canProcessInParallel,
      reason: group.reason,
    }));
  } catch (error: unknown) {
    throw new Error(`Failed to group independent todos: ${(error as Error).message}`);
  }
}

/**
 * Check if two todos can be processed in parallel
 */
export async function canProcessTodosInParallelActivity(
  workspacePath: string,
  todoId1: string,
  todoId2: string
): Promise<{ canProcessInParallel: boolean }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const canParallel = await todoParallelService.canProcessInParallel(
      actualWorkspacePath,
      todoId1,
      todoId2
    );

    return { canProcessInParallel: canParallel };
  } catch (error: unknown) {
    throw new Error(`Failed to check parallel processing: ${(error as Error).message}`);
  }
}

/**
 * Generate dependency visualization
 */
export async function generateTodoVisualizationActivity(
  workspacePath: string,
  taskId: string,
  format: 'mermaid' | 'dot' | 'json' | 'all' = 'all'
): Promise<{
  mermaid?: string;
  dot?: string;
  json?: string;
}> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const visualizations = await todoVisualizationService.generateVisualizations(
      actualWorkspacePath,
      taskId
    );

    if (format === 'all') {
      return visualizations;
    }

    return {
      [format]: visualizations[format],
    };
  } catch (error: unknown) {
    throw new Error(`Failed to generate visualization: ${(error as Error).message}`);
  }
}

/**
 * Create todo dynamically during execution
 */
export async function createTodoDynamicallyActivity(
  workspacePath: string,
  taskId: string,
  title: string,
  description?: string,
  priority?: 'critical' | 'high' | 'medium' | 'low'
): Promise<{ id: string; title: string; priority: string }> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todo = await todoService.createTodo(
      actualWorkspacePath,
      taskId,
      title,
      description,
      priority
    );

    return {
      id: todo.id,
      title: todo.title,
      priority: todo.priority,
    };
  } catch (error: unknown) {
    throw new Error(`Failed to create todo dynamically: ${(error as Error).message}`);
  }
}
