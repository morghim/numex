/**
 * Todo Parallel Processing Service
 * Identifies independent todos that can be processed in parallel
 */

import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { TodoRepository, Todo } from '../database/repositories/todo.repository.js';

export interface TodoGroup {
  todos: Todo[];
  canProcessInParallel: boolean;
  reason: string;
}

export class TodoParallelService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Group todos into independent sets that can be processed in parallel
   */
  async groupIndependentTodos(
    workspacePath: string,
    taskId: string
  ): Promise<TodoGroup[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const readyTodos = todoRepo.getReadyTodos(taskId);

      if (readyTodos.length === 0) {
        return [];
      }

      // Build dependency graph
      const dependencyMap = new Map<string, Set<string>>();
      const reverseDependencyMap = new Map<string, Set<string>>();

      for (const todo of readyTodos) {
        const dependencies = todoRepo.getDependencies(todo.id);
        const dependents = todoRepo.getDependents(todo.id);

        dependencyMap.set(todo.id, new Set(dependencies.map((d) => d.id)));
        reverseDependencyMap.set(todo.id, new Set(dependents.map((d) => d.id)));
      }

      // Find independent groups (todos with no dependencies on each other)
      const groups: TodoGroup[] = [];
      const processed = new Set<string>();

      for (const todo of readyTodos) {
        if (processed.has(todo.id)) {
          continue;
        }

        // Find all todos that are independent of this one
        const independentSet: Todo[] = [todo];
        processed.add(todo.id);

        for (const otherTodo of readyTodos) {
          if (processed.has(otherTodo.id)) {
            continue;
          }

          // Check if they're independent (no dependencies between them)
          const thisDeps = dependencyMap.get(todo.id) || new Set();
          const otherDeps = dependencyMap.get(otherTodo.id) || new Set();
          const thisDependents = reverseDependencyMap.get(todo.id) || new Set();
          const otherDependents = reverseDependencyMap.get(otherTodo.id) || new Set();

          // Independent if:
          // - This doesn't depend on other
          // - Other doesn't depend on this
          // - They don't share dependencies that would conflict
          const isIndependent =
            !thisDeps.has(otherTodo.id) &&
            !otherDeps.has(todo.id) &&
            !thisDependents.has(otherTodo.id) &&
            !otherDependents.has(todo.id);

          if (isIndependent) {
            independentSet.push(otherTodo);
            processed.add(otherTodo.id);
          }
        }

        groups.push({
          todos: independentSet,
          canProcessInParallel: independentSet.length > 1,
          reason:
            independentSet.length > 1
              ? `${independentSet.length} independent todos can be processed in parallel`
              : 'Single todo, no parallel processing needed',
        });
      }

      return groups;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Check if two todos can be processed in parallel
   */
  async canProcessInParallel(
    workspacePath: string,
    todoId1: string,
    todoId2: string
  ): Promise<boolean> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);

      // Get dependencies for both todos
      const deps1 = todoRepo.getDependencies(todoId1);
      const deps2 = todoRepo.getDependencies(todoId2);
      const dependents1 = todoRepo.getDependents(todoId1);
      const dependents2 = todoRepo.getDependents(todoId2);

      // Check if they depend on each other
      const deps1Ids = new Set(deps1.map((d) => d.id));
      const deps2Ids = new Set(deps2.map((d) => d.id));
      const dependents1Ids = new Set(dependents1.map((d) => d.id));
      const dependents2Ids = new Set(dependents2.map((d) => d.id));

      // Can process in parallel if:
      // - Neither depends on the other
      // - They don't have conflicting dependencies
      return (
        !deps1Ids.has(todoId2) &&
        !deps2Ids.has(todoId1) &&
        !dependents1Ids.has(todoId2) &&
        !dependents2Ids.has(todoId1)
      );
    } finally {
      dbManager.close();
    }
  }
}

export const todoParallelService = new TodoParallelService();
