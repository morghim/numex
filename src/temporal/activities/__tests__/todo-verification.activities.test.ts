/**
 * Unit Tests for Todo Verification Activities
 * Tests verification logic for todo completion
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject, createTestTask, createTestTodo } from '../../../__tests__/helpers/test-fixtures';

vi.mock('../../../utils/workspace-path.js', () => ({
  mapWorkspacePath: (p: string) => p,
}));

import { verifyTodoCompletionActivity } from '../todo-verification.activities';

describe('Todo Verification Activities', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectId: string;
  let taskId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('todo-verification-test');
    testDb = new TestDatabase(testWorkspace, 'todo-verification');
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

  describe('verifyTodoCompletionActivity', () => {
    it('should verify todo already marked as completed in database', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Test Todo',
        status: 'completed',
      });

      const result = await verifyTodoCompletionActivity(testWorkspace, todo.id);
      expect(result.isCompleted).toBe(true);
      expect(result.verifiedBy).toBe('mcp');
      expect(result.reason).toContain('already marked as completed');
    });

    it('should verify completion from agent response', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Implement authentication system',
        status: 'in_progress',
      });

      const agentResponse = 'I have completed the authentication system. The implementation is done and tested.';

      const result = await verifyTodoCompletionActivity(
        testWorkspace,
        todo.id,
        agentResponse
      );
      expect(result.isCompleted).toBe(true);
      expect(result.verifiedBy).toBe('agent_response');
      expect(result.reason).toContain('Agent response indicates completion');
    });

    it('should not verify if agent response lacks completion indicators', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Implement authentication',
        status: 'in_progress',
      });

      const agentResponse = 'I am working on this task. Still in progress.';

      const result = await verifyTodoCompletionActivity(
        testWorkspace,
        todo.id,
        agentResponse
      );
      expect(result.isCompleted).toBe(false);
    });

    it('should not verify if todo is in progress without completion', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Test Todo',
        status: 'in_progress',
      });

      const result = await verifyTodoCompletionActivity(testWorkspace, todo.id);
      expect(result.isCompleted).toBe(false);
      expect(result.reason).toContain('in progress but completion not verified');
    });

    it('should return false for non-existent todo', async () => {
      const result = await verifyTodoCompletionActivity(
        testWorkspace,
        'non-existent-id'
      );
      expect(result.isCompleted).toBe(false);
      expect(result.reason).toBe('Todo not found');
    });

    it('should verify with various completion indicators', async () => {
      const dbManager = testDb.getDbManager()!;
      const indicators = ['completed', 'done', 'finished', 'implemented', 'created', 'added', 'fixed'];

      for (const indicator of indicators) {
        const todo = createTestTodo(dbManager, taskId, projectId, {
          title: 'Test feature implementation',
          status: 'in_progress',
        });

        const agentResponse = `I have ${indicator} the test feature implementation.`;

        const result = await verifyTodoCompletionActivity(
          testWorkspace,
          todo.id,
          agentResponse
        );
        expect(result.isCompleted).toBe(true);
        expect(result.verifiedBy).toBe('agent_response');
      }
    });
  });
});
