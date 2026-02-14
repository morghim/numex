/**
 * Unit Tests for TodoService
 * Tests the business logic for todo management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db';
import { createTestProject, createTestTask, createTestTodo, createTestTodos } from '../../__tests__/helpers/test-fixtures';
import { todoService } from '../todo.service';
import { TodoRepository } from '../../database/repositories/todo.repository';

describe('TodoService', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectId: string;
  let taskId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('todo-service-test');
    testDb = new TestDatabase(testWorkspace, 'todo-service');
    const dbManager = await testDb.initialize();

    // Create test project and task
    const project = createTestProject(dbManager, {
      workspacePath: testWorkspace,
    });
    projectId = project.id;

    const task = createTestTask(dbManager, projectId);
    taskId = task.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('extractTodosFromPlan', () => {
    it('should extract todos from markdown plan text', () => {
      const planText = `
## Implementation Plan

- Create user authentication system
- Add database migrations
- Implement API endpoints
- Write unit tests
      `;

      const todos = todoService.extractTodosFromPlan(planText);
      expect(todos).toHaveLength(4);
      expect(todos[0].title).toBe('Create user authentication system');
    });

    it('should skip invalid todos', () => {
      const planText = `
- Valid todo item
- ...
- etc
- TODO
      `;

      const todos = todoService.extractTodosFromPlan(planText);
      expect(todos).toHaveLength(1);
      expect(todos[0].title).toBe('Valid todo item');
    });

    it('should deduplicate similar todos', () => {
      const planText = `
- Create authentication system
- Create authentication system
- Add user login
      `;

      const todos = todoService.extractTodosFromPlan(planText);
      expect(todos.length).toBeLessThanOrEqual(2);
    });

    it('should determine priority from keywords', () => {
      const planText = `
- Critical: Fix security vulnerability
- High priority: Add feature
- Nice to have: Optional feature
- Medium priority task
      `;

      const todos = todoService.extractTodosFromPlan(planText);
      expect(todos[0].priority).toBe('critical');
      expect(todos[1].priority).toBe('high');
      expect(todos[2].priority).toBe('low'); // "nice to have" should be low
    });
  });

  describe('getPendingTodos', () => {
    it('should return pending and in_progress todos', async () => {
      const dbManager = testDb.getDbManager()!;
      const todoRepo = new TodoRepository(dbManager);

      // Create todos with different statuses
      createTestTodo(dbManager, taskId, projectId, { title: 'Pending 1', status: 'pending' });
      createTestTodo(dbManager, taskId, projectId, { title: 'In Progress', status: 'in_progress' });
      createTestTodo(dbManager, taskId, projectId, { title: 'Completed', status: 'completed' });
      createTestTodo(dbManager, taskId, projectId, { title: 'Pending 2', status: 'pending' });

      const pendingTodos = await todoService.getPendingTodos(testWorkspace, taskId);
      expect(pendingTodos).toHaveLength(3);
      expect(
        pendingTodos.every((t) => t.status === 'pending' || t.status === 'in_progress')
      ).toBe(true);
    });

    it('should return empty array when no pending todos', async () => {
      const pendingTodos = await todoService.getPendingTodos(testWorkspace, taskId);
      expect(pendingTodos).toHaveLength(0);
    });
  });

  describe('getReadyTodos', () => {
    it('should return todos with all dependencies completed', async () => {
      const dbManager = testDb.getDbManager()!;
      
      // Create todos with dependencies
      const todo1 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Todo 1',
        status: 'pending',
      });
      const todo2 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Todo 2',
        status: 'pending',
      });
      const todo3 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Todo 3',
        status: 'pending',
      });

      const todoRepo = new TodoRepository(dbManager);
      // Todo2 depends on Todo1
      todoRepo.addDependency(todo2.id, todo1.id);
      // Todo3 depends on Todo2
      todoRepo.addDependency(todo3.id, todo2.id);

      // Initially, only Todo1 should be ready
      let readyTodos = await todoService.getReadyTodos(testWorkspace, taskId);
      expect(readyTodos).toHaveLength(1);
      expect(readyTodos[0].id).toBe(todo1.id);

      // Complete Todo1
      await todoService.updateTodoStatus(testWorkspace, todo1.id, 'completed');

      // Now Todo2 should be ready
      readyTodos = await todoService.getReadyTodos(testWorkspace, taskId);
      expect(readyTodos).toHaveLength(1);
      expect(readyTodos[0].id).toBe(todo2.id);
    });
  });

  describe('checkTodosCompletion', () => {
    it('should return true when all todos are completed', async () => {
      const dbManager = testDb.getDbManager()!;
      
      createTestTodos(dbManager, taskId, projectId, 3, { status: 'completed' });

      const allCompleted = await todoService.checkTodosCompletion(testWorkspace, taskId);
      expect(allCompleted).toBe(true);
    });

    it('should return false when some todos are not completed', async () => {
      const dbManager = testDb.getDbManager()!;
      
      createTestTodo(dbManager, taskId, projectId, { status: 'completed' });
      createTestTodo(dbManager, taskId, projectId, { status: 'pending' });
      createTestTodo(dbManager, taskId, projectId, { status: 'completed' });

      const allCompleted = await todoService.checkTodosCompletion(testWorkspace, taskId);
      expect(allCompleted).toBe(false);
    });

    it('should return false when no todos exist', async () => {
      const allCompleted = await todoService.checkTodosCompletion(testWorkspace, taskId);
      expect(allCompleted).toBe(false);
    });
  });

  describe('updateTodoStatus', () => {
    it('should update todo status', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Test Todo',
        status: 'pending',
      });

      const updated = await todoService.updateTodoStatus(testWorkspace, todo.id, 'in_progress');
      expect(updated).not.toBeNull();
      expect(updated?.status).toBe('in_progress');
    });

    it('should return null for non-existent todo', async () => {
      const updated = await todoService.updateTodoStatus(
        testWorkspace,
        'non-existent-id',
        'completed'
      );
      expect(updated).toBeNull();
    });
  });

  describe('hasAllDependenciesCompleted', () => {
    it('should return true when todo has no dependencies', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId);

      const hasAllCompleted = await todoService.hasAllDependenciesCompleted(
        testWorkspace,
        todo.id
      );
      expect(hasAllCompleted).toBe(true);
    });

    it('should return true when all dependencies are completed', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo1 = createTestTodo(dbManager, taskId, projectId, { status: 'completed' });
      const todo2 = createTestTodo(dbManager, taskId, projectId);

      const todoRepo = new TodoRepository(dbManager);
      todoRepo.addDependency(todo2.id, todo1.id);

      const hasAllCompleted = await todoService.hasAllDependenciesCompleted(
        testWorkspace,
        todo2.id
      );
      expect(hasAllCompleted).toBe(true);
    });

    it('should return false when dependencies are not completed', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo1 = createTestTodo(dbManager, taskId, projectId, { status: 'pending' });
      const todo2 = createTestTodo(dbManager, taskId, projectId);

      const todoRepo = new TodoRepository(dbManager);
      todoRepo.addDependency(todo2.id, todo1.id);

      const hasAllCompleted = await todoService.hasAllDependenciesCompleted(
        testWorkspace,
        todo2.id
      );
      expect(hasAllCompleted).toBe(false);
    });
  });
});
