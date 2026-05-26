/**
 * Integration Tests for Todo Loop Completion
 * Tests the complete flow of agent loop enforcing todo completion
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../helpers/test-db';
import {
  createTestProject,
  createTestTask,
  createTestTodo,
  createTestTodos,
} from '../helpers/test-fixtures';

vi.mock('../../utils/workspace-path.js', () => ({
  mapWorkspacePath: (p: string) => p,
}));

import { todoService } from '../../services/todo.service';
import {
  getPendingTodosActivity,
  getReadyTodosActivity,
  checkTodosCompletionActivity,
  updateTodoStatusActivity,
  checkTodoDependenciesActivity,
} from '../../temporal/activities/todo.activities';
import { verifyTodoCompletionActivity } from '../../temporal/activities/todo-verification.activities';
import { TodoRepository } from '../../database/repositories/todo.repository';

describe('Todo Loop Completion Integration', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectId: string;
  let taskId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('todo-loop-integration-test');
    testDb = new TestDatabase(testWorkspace, 'todo-loop-integration');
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

  describe('Complete Todo Loop Flow', () => {
    it('should complete all todos in sequence', async () => {
      const dbManager = testDb.getDbManager()!;
      
      // Create 3 todos
      const todos = createTestTodos(dbManager, taskId, projectId, 3, {
        status: 'pending',
        priority: 'medium',
      });

      // Simulate the todo loop workflow
      let completedCount = 0;
      let iterations = 0;
      const maxIterations = 10;

      while (iterations < maxIterations) {
        iterations++;

        // Get ready todos
        const readyTodos = await getReadyTodosActivity(testWorkspace, taskId);
        
        if (readyTodos.length === 0) {
          // Check if all completed
          const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
          if (allCompleted) {
            break;
          }
          continue;
        }

        // Process each ready todo
        for (const todo of readyTodos) {
          // Mark as in_progress
          await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');

          // Simulate agent completion (in real flow, this would call getAgentResponseActivity)
          const agentResponse = `I have completed ${todo.title}. The task is done.`;

          // Verify completion
          const verification = await verifyTodoCompletionActivity(
            testWorkspace,
            todo.id,
            agentResponse
          );

          if (verification.isCompleted) {
            await updateTodoStatusActivity(testWorkspace, todo.id, 'completed');
            completedCount++;
          }
        }
      }

      // Verify all todos are completed
      const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
      expect(allCompleted).toBe(true);
      expect(completedCount).toBe(3);
    });

    it('should respect dependencies and process in correct order', async () => {
      const dbManager = testDb.getDbManager()!;
      const todoRepo = new TodoRepository(dbManager);

      // Create todos with dependencies: todo2 -> todo1, todo3 -> todo2
      const todo1 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Setup database',
        status: 'pending',
      });
      const todo2 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Create models',
        status: 'pending',
      });
      const todo3 = createTestTodo(dbManager, taskId, projectId, {
        title: 'Create API endpoints',
        status: 'pending',
      });

      todoRepo.addDependency(todo2.id, todo1.id);
      todoRepo.addDependency(todo3.id, todo2.id);

      const processingOrder: string[] = [];

      // Simulate workflow
      let iterations = 0;
      const maxIterations = 10;

      while (iterations < maxIterations) {
        iterations++;

        const readyTodos = await getReadyTodosActivity(testWorkspace, taskId);
        
        if (readyTodos.length === 0) {
          const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
          if (allCompleted) break;
          continue;
        }

        for (const todo of readyTodos) {
          processingOrder.push(todo.id);

          await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');
          
          const agentResponse = `Completed ${todo.title}`;
          const verification = await verifyTodoCompletionActivity(
            testWorkspace,
            todo.id,
            agentResponse
          );

          if (verification.isCompleted) {
            await updateTodoStatusActivity(testWorkspace, todo.id, 'completed');
          }
        }
      }

      // Verify processing order: todo1 -> todo2 -> todo3
      expect(processingOrder[0]).toBe(todo1.id);
      expect(processingOrder[1]).toBe(todo2.id);
      expect(processingOrder[2]).toBe(todo3.id);

      const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
      expect(allCompleted).toBe(true);
    });

    it('should retry failed todos', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Difficult task',
        status: 'pending',
      });

      let attemptCount = 0;
      const maxRetries = 3;

      // Simulate workflow with retries
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        attemptCount++;

        await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');

        // Simulate agent response (fail first 2 attempts)
        const agentResponse =
          attempt < 2
            ? 'Still working on this task...'
            : 'I have completed the difficult task successfully.';

        const verification = await verifyTodoCompletionActivity(
          testWorkspace,
          todo.id,
          agentResponse
        );

        if (verification.isCompleted) {
          await updateTodoStatusActivity(testWorkspace, todo.id, 'completed');
          break;
        }

        if (attempt === maxRetries) {
          await updateTodoStatusActivity(testWorkspace, todo.id, 'blocked');
        }
      }

      const finalTodo = await todoService.getTodosByTask(testWorkspace, taskId);
      expect(finalTodo[0].status).toBe('completed');
      expect(attemptCount).toBe(3); // Initial attempt + 2 retries
    });

    it('should enforce completion verification before marking done', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'Test todo',
        status: 'pending',
      });

      await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');

      // Agent response without completion indicators
      const agentResponse = 'I am still working on this. Progress is good.';

      const verification = await verifyTodoCompletionActivity(
        testWorkspace,
        todo.id,
        agentResponse
      );

      // Should not be verified
      expect(verification.isCompleted).toBe(false);

      // Todo should remain in_progress, not completed
      const currentTodo = await todoService.getTodosByTask(testWorkspace, taskId);
      expect(currentTodo[0].status).toBe('in_progress');
    });

    it('should handle MCP updates during processing', async () => {
      const dbManager = testDb.getDbManager()!;
      const todo = createTestTodo(dbManager, taskId, projectId, {
        title: 'MCP managed todo',
        status: 'pending',
      });

      // Simulate agent starting work
      await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');

      // Simulate MCP update (agent marks as completed via MCP)
      await updateTodoStatusActivity(testWorkspace, todo.id, 'completed');

      // Verification should detect MCP completion
      const verification = await verifyTodoCompletionActivity(testWorkspace, todo.id);
      expect(verification.isCompleted).toBe(true);
      expect(verification.verifiedBy).toBe('mcp');
    });

    it('should complete workflow when all todos done', async () => {
      const dbManager = testDb.getDbManager()!;
      const todos = createTestTodos(dbManager, taskId, projectId, 5, {
        status: 'pending',
      });

      // Process all todos
      for (const todo of todos) {
        await updateTodoStatusActivity(testWorkspace, todo.id, 'in_progress');
        
        const agentResponse = `Completed ${todo.title}`;
        const verification = await verifyTodoCompletionActivity(
          testWorkspace,
          todo.id,
          agentResponse
        );

        if (verification.isCompleted) {
          await updateTodoStatusActivity(testWorkspace, todo.id, 'completed');
        }
      }

      // Verify all completed
      const allCompleted = await checkTodosCompletionActivity(testWorkspace, taskId);
      expect(allCompleted).toBe(true);

      // Verify no pending todos remain
      const pendingTodos = await getPendingTodosActivity(testWorkspace, taskId);
      expect(pendingTodos).toHaveLength(0);
    });
  });
});
