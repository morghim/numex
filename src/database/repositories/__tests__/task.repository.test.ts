/**
 * Unit Tests for TaskRepository
 * Tests task CRUD operations
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { TaskRepository, CreateTaskInput } from '../task.repository';

describe('TaskRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let taskRepo: TaskRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('task-repo-test');
    testDb = new TestDatabase(testWorkspace, 'task-repo');
    const dbManager = await testDb.initialize();
    taskRepo = new TaskRepository(dbManager);

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create task', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Implement feature',
        state: 'BACKLOG',
      };

      const task = taskRepo.create(input);

      expect(task.id).toBeDefined();
      expect(task.title).toBe('Implement feature');
      expect(task.state).toBe('BACKLOG');
    });

    it('should require project ID', () => {
      const input: any = {
        title: 'Test',
        state: 'BACKLOG',
      };

      expect(() => taskRepo.create(input)).toThrow('Project ID is required');
    });

    it('should require title', () => {
      const input: any = {
        projectId,
        state: 'BACKLOG',
      };

      expect(() => taskRepo.create(input)).toThrow('Task title is required');
    });

    it('should require state', () => {
      const input: any = {
        projectId,
        title: 'Test',
      };

      expect(() => taskRepo.create(input)).toThrow('Task state is required');
    });

    it('should create with description', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        description: 'Detailed description',
        state: 'BACKLOG',
      };

      const task = taskRepo.create(input);
      expect(task.description).toBe('Detailed description');
    });

    it('should create with priority', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        state: 'BACKLOG',
        priority: 'high',
      };

      const task = taskRepo.create(input);
      expect(task.priority).toBe('HIGH');
    });

    it('should normalize priority to uppercase', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        state: 'BACKLOG',
        priority: 'critical',
      };

      const task = taskRepo.create(input);
      expect(task.priority).toBe('CRITICAL');
    });

    it('should create with GitHub issue number', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        state: 'BACKLOG',
        githubIssueNumber: 123,
      };

      const task = taskRepo.create(input);
      expect(task.githubIssueNumber).toBe(123);
    });

    it('should create with file lists', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        state: 'BACKLOG',
        filesToModify: ['file1.ts', 'file2.ts'],
        filesToRead: ['config.json'],
        filesToIgnore: ['*.test.ts'],
      };

      const task = taskRepo.create(input);
      expect(task.filesToModify).toEqual(['file1.ts', 'file2.ts']);
      expect(task.filesToRead).toEqual(['config.json']);
      expect(task.filesToIgnore).toEqual(['*.test.ts']);
    });

    it('should create with dependencies and blockers', () => {
      const input: CreateTaskInput = {
        projectId,
        title: 'Test',
        state: 'BACKLOG',
        dependencies: ['task-1', 'task-2'],
        blockers: ['blocked-by-1'],
      };

      const task = taskRepo.create(input);
      expect(task.dependencies).toEqual(['task-1', 'task-2']);
      expect(task.blockers).toEqual(['blocked-by-1']);
    });
  });

  describe('getById', () => {
    it('should find task by ID', () => {
      const created = taskRepo.create({
        projectId,
        title: 'Test',
        state: 'BACKLOG',
      });

      const found = taskRepo.getById(created.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
    });

    it('should return null for non-existent task', () => {
      const found = taskRepo.getById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('getByProject', () => {
    it('should find all tasks for project', () => {
      taskRepo.create({
        projectId,
        title: 'Task 1',
        state: 'BACKLOG',
      });

      taskRepo.create({
        projectId,
        title: 'Task 2',
        state: 'IN_PROGRESS',
      });

      const tasks = taskRepo.getByProject(projectId);

      expect(tasks).toHaveLength(2);
      expect(tasks.every(t => t.projectId === projectId)).toBe(true);
    });

    it('should return empty array for project with no tasks', () => {
      const tasks = taskRepo.getByProject('other-project');
      expect(tasks).toHaveLength(0);
    });
  });

  describe('update', () => {
    it('should update task title', () => {
      const task = taskRepo.create({
        projectId,
        title: 'Original',
        state: 'BACKLOG',
      });

      const updated = taskRepo.update(task.id, { title: 'Updated' });

      expect(updated).not.toBeNull();
      expect(updated?.title).toBe('Updated');
    });

    it('should update task state', () => {
      const task = taskRepo.create({
        projectId,
        title: 'Test',
        state: 'BACKLOG',
      });

      const updated = taskRepo.update(task.id, { state: 'IN_PROGRESS' });

      expect(updated?.state).toBe('IN_PROGRESS');
    });

    it('should update task priority', () => {
      const task = taskRepo.create({
        projectId,
        title: 'Test',
        state: 'BACKLOG',
      });

      const updated = taskRepo.update(task.id, { priority: 'CRITICAL' });

      expect(updated?.priority).toBe('CRITICAL');
    });

    it('should return null for non-existent task', () => {
      const result = taskRepo.update('non-existent', { title: 'Test' });
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete task', () => {
      const task = taskRepo.create({
        projectId,
        title: 'Test',
        state: 'BACKLOG',
      });

      const success = taskRepo.delete(task.id);
      expect(success).toBe(true);

      const found = taskRepo.getById(task.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent task', () => {
      const result = taskRepo.delete('non-existent');
      expect(result).toBe(false);
    });
  });

  describe('getByState', () => {
    it('should filter by state', () => {
      taskRepo.create({
        projectId,
        title: 'Backlog',
        state: 'BACKLOG',
      });

      taskRepo.create({
        projectId,
        title: 'In Progress',
        state: 'IN_PROGRESS',
      });

      const tasks = taskRepo.getByProject(projectId);
      const backlog = tasks.filter(t => t.state === 'BACKLOG');
      const inProgress = tasks.filter(t => t.state === 'IN_PROGRESS');

      expect(backlog).toHaveLength(1);
      expect(inProgress).toHaveLength(1);
    });
  });

  describe('assignAgent', () => {
    it('should assign agent to task', () => {
      const task = taskRepo.create({
        projectId,
        title: 'Test',
        state: 'BACKLOG',
      });

      const updated = taskRepo.update(task.id, { assignedAgent: 'agent-1' });

      expect(updated?.assignedAgent).toBe('agent-1');
    });
  });
});
