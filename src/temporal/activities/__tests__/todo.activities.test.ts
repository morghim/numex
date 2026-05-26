/**
 * Unit Tests for Todo Activities
 * Tests Temporal activities for todo operations
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject, createTestTask, createTestTodo } from '../../../__tests__/helpers/test-fixtures';

// Ensure activities use the same workspace path as the test DB (no Docker/host mapping)
vi.mock('../../../utils/workspace-path.js', () => ({
  mapWorkspacePath: (p: string) => p,
}));

import {
  getPendingTodosActivity,
  updateTodoStatusActivity,
  checkTodosCompletionActivity,
  getReadyTodosActivity,
  checkTodoDependenciesActivity,
} from '../todo.activities';

describe('Todo Activities', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectId: string;
  let taskId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('todo-activities-test');
    testDb = new TestDatabase(testWorkspace, 'todo-activities');
    const dbManager = await testDb.initialize();

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;

    const task = createTestTask(dbManager, projectId);
    taskId = task.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('getPendingTodosActivity', () => {
    it('should return pending todos for a task', async () => {
      const dbManager = testDb.getDbManager()!;
      createTestTodo(dbManager, taskId, projectId, { title: 'Todo 1', status: 'pending' });
      createTestTodo(dbManager, taskId, projectId, { title: 'Todo 2', status: 'pending' });
      createTestTodo(dbManager, taskId, projectId, { title: 'Todo 3', status: 'completed' });

      const todos = await getPendingTodosActivity(testWorkspace, taskId);
      expect(todos).toHaveLength(2);
      expect(todos.every((t) => t.status === 'pending')).toBe(true);
    });

    it('should return empty array when no pending todos', async () => {
      const todos = await getPendingTodosActivity(testWorkspace, taskId);
      expect(todos).toHaveLength(0);
    });
  });

  describe('updateTodoStatusActivity', () => {
    it('should update todo status', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, { status: 'pending' });

      const result = await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');
      expect(result.id).toBe(todo.id);
      expect(result.status).toBe('in_progress');
    });

    it('should throw error for non-existent todo', async () => {
      await expect(
        updateTodoStatusActivity(testWorkspace, 'non-existent-id', 'completed')
      ).rejects.toThrow('Todo not found');
    });
  });

  describe('checkTodosCompletionActivity', () => {
    it('should return true when all todos are completed', async () => {
      const dbManager = testDb.getDbManager()!;
      createTestTodo(dbManager, taskId, projectId, { status: 'completed' });
      createTestTodo(dbManager, taskId, projectId, { status: 'completed' });

      const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
      expect(allCompleted).toBe(true);
    });

    it('should return false when some todos are not completed', async () => {
      const dbManager = testDb.getDbManager()!;
      createTestTodo(dbManager, taskId, projectId, { status: 'completed' });
      createTestTodo(dbManager, taskId, projectId, { status: 'pending' });

      const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
      expect(allCompleted).toBe(false);
    });
  });

  describe('getReadyTodosActivity', () => {
    it('should return only todos with completed dependencies', async () => {
      const dbManager = testDb.getDbManager()!;
      const { TodoRepository } = await import('../../../database/repositories/todo.repository');
      const todoRepo = new TodoRepository(dbManager);

      const todo1 = createTestTodo(dbManager, taskId, projectId, { status: 'pending' });
      const todo2 = createTestTodo(dbManager, taskId, projectId, { status: 'pending' });

      // Todo2 depends on Todo1
      todoRepo.addDependency(todo2.id, todo1.id);

      // Initially only Todo1 should be ready
      let readyTodos = await getReadyTodosActivity(testWorkspace, taskId);
      expect(readyTodos).toHaveLength(1);
      expect(readyTodos[0].id).toBe(todo1.id);

      // Complete Todo1
      await updateTodoStatusActivity(testWorkspace, todo1.id, 'completed');

      // Now Todo2 should be ready
      readyTodos = await getReadyTodosActivity(testWorkspace, taskId);
      expect(readyTodos).toHaveLength(1);
      expect(readyTodos[0].id).toBe(todo2.id);
    });
  });

  describe('checkTodoDependenciesActivity', () => {
    it('should return dependency status', async () => {
      const dbManager = testDb.getDbManager()!;
      const { TodoRepository } = await import('../../../database/repositories/todo.repository');
      const todoRepo = new TodoRepository(dbManager);

      const todo1 = createTestTodo(dbManager, taskId, projectId, { status: 'completed' });
      const todo2 = createTestTodo(dbManager, taskId, projectId);

      todoRepo.addDependency(todo2.id, todo1.id);

      const result = await checkTodoDependenciesActivity(testWorkspace, todo2.id);
      expect(result.hasAllDependenciesCompleted).toBe(true);
      expect(result.dependencyCount).toBe(1);
    });

    it('should return false when dependencies are not completed', async () => {
      const dbManager = testDb.getDbManager()!;
      const { TodoRepository } = await import('../../../database/repositories/todo.repository');
      const todoRepo = new TodoRepository(dbManager);

      const todo1 = createTestTodo(dbManager, taskId, projectId, { status: 'pending' });
      const todo2 = createTestTodo(dbManager, taskId, projectId);

      todoRepo.addDependency(todo2.id, todo1.id);

      const result = await checkTodoDependenciesActivity(testWorkspace, todo2.id);
      expect(result.hasAllDependenciesCompleted).toBe(false);
      expect(result.dependencyCount).toBe(1);
    });
  });
});
