/**
 * Unit Tests for TodoRepository
 * Tests todo CRUD operations
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { TodoRepository, CreateTodoInput, UpdateTodoInput } from '../todo.repository';

describe('TodoRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let todoRepo: TodoRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('todo-repo-test');
    testDb = new TestDatabase(testWorkspace, 'todo-repo');
    const dbManager = await testDb.initialize();
    todoRepo = new TodoRepository(dbManager);

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create todo', () => {
      const input: CreateTodoInput = {
        taskId: 'task-1',
        projectId,
        title: 'Implement feature',
      };

      const todo = todoRepo.create(input);

      expect(todo.id).toBeDefined();
      expect(todo.title).toBe('Implement feature');
      expect(todo.status).toBe('pending');
      expect(todo.priority).toBe('medium');
    });

    it('should require task ID', () => {
      const input: any = {
        projectId,
        title: 'Test',
      };

      expect(() => todoRepo.create(input)).toThrow('Task ID is required');
    });

    it('should require project ID', () => {
      const input: any = {
        taskId: 'task-1',
        title: 'Test',
      };

      expect(() => todoRepo.create(input)).toThrow('Project ID is required');
    });

    it('should require title', () => {
      const input: any = {
        taskId: 'task-1',
        projectId,
      };

      expect(() => todoRepo.create(input)).toThrow('Todo title is required');
    });

    it('should create with custom status', () => {
      const input: CreateTodoInput = {
        taskId: 'task-1',
        projectId,
        title: 'Test',
        status: 'in_progress',
      };

      const todo = todoRepo.create(input);
      expect(todo.status).toBe('in_progress');
    });

    it('should create with custom priority', () => {
      const input: CreateTodoInput = {
        taskId: 'task-1',
        projectId,
        title: 'Test',
        priority: 'high',
      };

      const todo = todoRepo.create(input);
      expect(todo.priority).toBe('high');
    });

    it('should create with description', () => {
      const input: CreateTodoInput = {
        taskId: 'task-1',
        projectId,
        title: 'Test',
        description: 'Detailed description',
      };

      const todo = todoRepo.create(input);
      expect(todo.description).toBe('Detailed description');
    });

    it('should create with metadata', () => {
      const input: CreateTodoInput = {
        taskId: 'task-1',
        projectId,
        title: 'Test',
        metadata: { key: 'value', count: 42 },
      };

      const todo = todoRepo.create(input);
      expect(todo.metadata).toEqual({ key: 'value', count: 42 });
    });
  });

  describe('getById', () => {
    it('should find todo by ID', () => {
      const created = todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Test',
      });

      const found = todoRepo.getById(created.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
    });

    it('should return null for non-existent todo', () => {
      const found = todoRepo.getById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('getByTaskId', () => {
    it('should find todos by task ID', () => {
      todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Todo 1',
      });

      todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Todo 2',
      });

      const todos = todoRepo.getByTaskId('task-1');

      expect(todos).toHaveLength(2);
      expect(todos.every(t => t.taskId === 'task-1')).toBe(true);
    });

    it('should return empty array for task with no todos', () => {
      const todos = todoRepo.getByTaskId('non-existent');
      expect(todos).toHaveLength(0);
    });
  });

  describe('update', () => {
    it('should update todo title', () => {
      const todo = todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Original',
      });

      const update: UpdateTodoInput = {
        title: 'Updated',
      };

      const updated = todoRepo.update(todo.id, update);

      expect(updated).not.toBeNull();
      expect(updated?.title).toBe('Updated');
    });

    it('should update todo status', () => {
      const todo = todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Test',
      });

      const updated = todoRepo.update(todo.id, { status: 'completed' });

      expect(updated?.status).toBe('completed');
      expect(updated?.completedAt).not.toBeNull();
    });

    it('should update todo priority', () => {
      const todo = todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Test',
      });

      const updated = todoRepo.update(todo.id, { priority: 'critical' });

      expect(updated?.priority).toBe('critical');
    });

    it('should return null for non-existent todo', () => {
      const result = todoRepo.update('non-existent', { title: 'Test' });
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete todo', () => {
      const todo = todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Test',
      });

      const success = todoRepo.delete(todo.id);
      expect(success).toBe(true);

      const found = todoRepo.getById(todo.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent todo', () => {
      const result = todoRepo.delete('non-existent');
      expect(result).toBe(false);
    });
  });

  describe('getByStatus', () => {
    it('should filter by status', () => {
      todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'Pending',
        status: 'pending',
      });

      todoRepo.create({
        taskId: 'task-1',
        projectId,
        title: 'In Progress',
        status: 'in_progress',
      });

      const pending = todoRepo.getByTaskId('task-1').filter(t => t.status === 'pending');
      const inProgress = todoRepo.getByTaskId('task-1').filter(t => t.status === 'in_progress');

      expect(pending).toHaveLength(1);
      expect(inProgress).toHaveLength(1);
    });
  });
});
