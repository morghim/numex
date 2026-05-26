/**
 * Unit Tests for Task Activities
 * Tests Temporal activities for task operations
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { taskService } from '../../../services/task.service';
import * as workspacePathUtil from '../../../utils/workspace-path';

// Mock dependencies
vi.mock('../../../services/task.service', () => ({
  taskService: {
    updateTaskState: vi.fn(),
    assignTask: vi.fn(),
    getTask: vi.fn(),
    getReadyTasks: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

// Import after mocks
import {
  updateTaskStateActivity,
  assignTaskActivity,
  getTaskActivity,
} from '../task.activities';

describe('Task Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workspacePathUtil.mapWorkspacePath).mockImplementation((path) => path);
  });

  describe('updateTaskStateActivity', () => {
    it('should update task state successfully', async () => {
      const mockTask = { id: 'task-1', state: 'in_progress' };
      vi.mocked(taskService.updateTaskState).mockResolvedValue(mockTask);

      const result = await updateTaskStateActivity('/workspace', 'task-1', 'in_progress');

      expect(taskService.updateTaskState).toHaveBeenCalledWith('/workspace', 'task-1', 'in_progress');
      expect(result).toEqual(mockTask);
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(taskService.updateTaskState).mockResolvedValue({ id: 'task-1' });

      await updateTaskStateActivity('/original/workspace', 'task-1', 'testing');

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(taskService.updateTaskState).toHaveBeenCalledWith('/mapped/workspace', 'task-1', 'testing');
    });

    it('should throw error on failure', async () => {
      vi.mocked(taskService.updateTaskState).mockRejectedValue(new Error('Update failed'));

      await expect(
        updateTaskStateActivity('/workspace', 'task-1', 'done')
      ).rejects.toThrow('Failed to update task state: Update failed');
    });

    it('should handle different states', async () => {
      const states = ['backlog', 'ready', 'in_progress', 'testing', 'done'];
      
      for (const state of states) {
        vi.mocked(taskService.updateTaskState).mockResolvedValue({ id: 'task-1', state });
        
        const result = await updateTaskStateActivity('/workspace', 'task-1', state);
        
        expect(result.state).toBe(state);
      }
    });
  });

  describe('assignTaskActivity', () => {
    it('should assign task to agent successfully', async () => {
      const mockTask = { id: 'task-1', assignedAgent: 'agent-1' };
      vi.mocked(taskService.assignTask).mockResolvedValue(mockTask);

      const result = await assignTaskActivity('/workspace', 'task-1', 'agent-1');

      expect(taskService.assignTask).toHaveBeenCalledWith('/workspace', 'task-1', 'agent-1');
      expect(result).toEqual(mockTask);
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(taskService.assignTask).mockResolvedValue({ id: 'task-1' });

      await assignTaskActivity('/original/workspace', 'task-1', 'agent-1');

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(taskService.assignTask).toHaveBeenCalledWith('/mapped/workspace', 'task-1', 'agent-1');
    });

    it('should throw error on assignment failure', async () => {
      vi.mocked(taskService.assignTask).mockRejectedValue(new Error('Assignment failed'));

      await expect(
        assignTaskActivity('/workspace', 'task-1', 'agent-1')
      ).rejects.toThrow('Failed to assign task: Assignment failed');
    });

    it('should handle different agent IDs', async () => {
      const agentIds = ['agent-1', 'agent-2', 'agent-main', 'agent-research'];
      
      for (const agentId of agentIds) {
        vi.mocked(taskService.assignTask).mockResolvedValue({ id: 'task-1', assignedAgent: agentId });
        
        const result = await assignTaskActivity('/workspace', 'task-1', agentId);
        
        expect(result.assignedAgent).toBe(agentId);
      }
    });
  });

  describe('getTaskActivity', () => {
    it('should get task successfully', async () => {
      const mockTask = {
        id: 'task-1',
        title: 'Test task',
        state: 'ready',
      };
      vi.mocked(taskService.getTask).mockResolvedValue(mockTask);

      const result = await getTaskActivity('/workspace', 'task-1');

      expect(taskService.getTask).toHaveBeenCalledWith('/workspace', 'task-1');
      expect(result).toEqual(mockTask);
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(taskService.getTask).mockResolvedValue({ id: 'task-1' });

      await getTaskActivity('/original/workspace', 'task-1');

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(taskService.getTask).toHaveBeenCalledWith('/mapped/workspace', 'task-1');
    });

    it('should throw error when task not found', async () => {
      vi.mocked(taskService.getTask).mockRejectedValue(new Error('Task not found'));

      await expect(
        getTaskActivity('/workspace', 'non-existent')
      ).rejects.toThrow('Failed to get task: Task not found');
    });

    it('should return complete task data', async () => {
      const mockTask = {
        id: 'task-1',
        title: 'Complete task',
        description: 'Full description',
        state: 'in_progress',
        assignedAgent: 'agent-1',
        filesToModify: ['file1.ts', 'file2.ts'],
        filesToRead: ['readme.md'],
      };
      vi.mocked(taskService.getTask).mockResolvedValue(mockTask);

      const result = await getTaskActivity('/workspace', 'task-1');

      expect(result.id).toBe('task-1');
      expect(result.title).toBe('Complete task');
      expect(result.filesToModify).toEqual(['file1.ts', 'file2.ts']);
    });
  });
});
