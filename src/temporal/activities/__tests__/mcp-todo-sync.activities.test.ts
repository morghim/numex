/**
 * Unit Tests for MCP Todo Sync Activities
 * Tests MCP todo synchronization activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../../services/mcp-todo-sync.service', () => ({
  mcpTodoSyncService: {
    syncMCPOperation: vi.fn(),
    getTodosForTask: vi.fn(),
    checkForMCPUpdates: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

import {
  syncMCPTodoOperationActivity,
  getTodosForMCPActivity,
  checkMCPUpdatesActivity,
} from '../mcp-todo-sync.activities';
import { mcpTodoSyncService } from '../../../services/mcp-todo-sync.service';
import { mapWorkspacePath } from '../../../utils/workspace-path';

describe('MCP Todo Sync Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mapWorkspacePath).mockImplementation((path) => path);
  });

  describe('syncMCPTodoOperationActivity', () => {
    it('should sync operation successfully', async () => {
      const mockResult = { success: true };
      vi.mocked(mcpTodoSyncService.syncMCPOperation).mockResolvedValue(mockResult);

      const operation = {
        type: 'create',
        todoId: 'todo-123',
        data: { title: 'Test Todo', status: 'pending' },
      };

      const result = await syncMCPTodoOperationActivity('/workspace', operation as any);

      expect(result.success).toBe(true);
      expect(mcpTodoSyncService.syncMCPOperation).toHaveBeenCalledWith('/workspace', operation);
    });

    it('should handle sync errors', async () => {
      vi.mocked(mcpTodoSyncService.syncMCPOperation).mockRejectedValue(
        new Error('Sync failed')
      );

      const operation = {
        type: 'update',
        todoId: 'todo-456',
        data: {},
      };

      const result = await syncMCPTodoOperationActivity('/workspace', operation as any);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Failed to sync MCP operation');
    });

    it('should map workspace path', async () => {
      const mockResult = { success: true };
      vi.mocked(mcpTodoSyncService.syncMCPOperation).mockResolvedValue(mockResult);
      vi.mocked(mapWorkspacePath).mockReturnValue('/mapped/workspace');

      const operation = { type: 'create', todoId: 'todo-1', data: {} };

      await syncMCPTodoOperationActivity('/original/workspace', operation as any);

      expect(mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(mcpTodoSyncService.syncMCPOperation).toHaveBeenCalledWith(
        '/mapped/workspace',
        operation
      );
    });
  });

  describe('getTodosForMCPActivity', () => {
    it('should get todos for task', async () => {
      const mockTodos = [
        {
          id: 'todo-1',
          title: 'Todo 1',
          status: 'pending',
          priority: 'high',
          taskId: 'task-123',
          projectId: 'project-1',
          description: null,
          orderIndex: 0,
          assignedAgent: null,
          workspacePath: null,
          metadata: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
        },
        {
          id: 'todo-2',
          title: 'Todo 2',
          status: 'in_progress',
          priority: 'medium',
          taskId: 'task-123',
          projectId: 'project-1',
          description: null,
          orderIndex: 1,
          assignedAgent: null,
          workspacePath: null,
          metadata: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
        },
      ];

      vi.mocked(mcpTodoSyncService.getTodosForTask).mockResolvedValue(mockTodos);

      const result = await getTodosForMCPActivity('/workspace', 'task-123');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: 'todo-1',
        title: 'Todo 1',
        status: 'pending',
        priority: 'high',
      });
    });

    it('should filter by status', async () => {
      const mockTodos = [
        {
          id: 'todo-1',
          title: 'Pending Todo',
          status: 'pending',
          priority: 'high',
          taskId: 'task-1',
          projectId: 'project-1',
          description: null,
          orderIndex: 0,
          assignedAgent: null,
          workspacePath: null,
          metadata: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
        },
      ];

      vi.mocked(mcpTodoSyncService.getTodosForTask).mockResolvedValue(mockTodos);

      const result = await getTodosForMCPActivity('/workspace', 'task-1', 'pending');

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('pending');
    });

    it('should throw on error', async () => {
      vi.mocked(mcpTodoSyncService.getTodosForTask).mockRejectedValue(
        new Error('Database error')
      );

      await expect(getTodosForMCPActivity('/workspace', 'task-1')).rejects.toThrow(
        'Failed to get todos for MCP'
      );
    });
  });

  describe('checkMCPUpdatesActivity', () => {
    it('should check for updates', async () => {
      const mockTodos = [
        {
          id: 'todo-1',
          title: 'Updated Todo',
          status: 'completed',
          priority: 'high',
          taskId: 'task-1',
          projectId: 'project-1',
          description: null,
          orderIndex: 0,
          assignedAgent: null,
          workspacePath: null,
          metadata: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
        },
      ];

      vi.mocked(mcpTodoSyncService.checkForMCPUpdates).mockResolvedValue(mockTodos);

      const lastCheckTime = new Date('2024-01-01').toISOString();
      const result = await checkMCPUpdatesActivity('/workspace', 'task-1', lastCheckTime);

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('id');
      expect(result[0]).toHaveProperty('title');
      expect(result[0]).toHaveProperty('status');
      expect(result[0]).toHaveProperty('updatedAt');
    });

    it('should return empty array for no updates', async () => {
      vi.mocked(mcpTodoSyncService.checkForMCPUpdates).mockResolvedValue([]);

      const lastCheckTime = new Date().toISOString();
      const result = await checkMCPUpdatesActivity('/workspace', 'task-1', lastCheckTime);

      expect(result).toHaveLength(0);
    });

    it('should parse ISO date string', async () => {
      vi.mocked(mcpTodoSyncService.checkForMCPUpdates).mockResolvedValue([]);

      const lastCheckTime = '2024-01-15T10:30:00.000Z';
      await checkMCPUpdatesActivity('/workspace', 'task-1', lastCheckTime);

      expect(mcpTodoSyncService.checkForMCPUpdates).toHaveBeenCalledWith(
        '/workspace',
        'task-1',
        new Date(lastCheckTime)
      );
    });

    it('should throw on error', async () => {
      vi.mocked(mcpTodoSyncService.checkForMCPUpdates).mockRejectedValue(
        new Error('Check failed')
      );

      const lastCheckTime = new Date().toISOString();

      await expect(
        checkMCPUpdatesActivity('/workspace', 'task-1', lastCheckTime)
      ).rejects.toThrow('Failed to check MCP updates');
    });
  });
});
