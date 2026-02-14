/**
 * Unit Tests for Advanced Todo Activities
 * Tests parallel processing and visualization activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../../services/todo-parallel.service', () => ({
  todoParallelService: {
    groupIndependentTodos: vi.fn(),
    canProcessInParallel: vi.fn(),
  },
}));

vi.mock('../../../services/todo-visualization.service', () => ({
  todoVisualizationService: {
    generateVisualizations: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

import {
  groupIndependentTodosActivity,
  canProcessTodosInParallelActivity,
  generateTodoVisualizationActivity,
} from '../todo-advanced.activities';
import { todoParallelService } from '../../../services/todo-parallel.service';
import { todoVisualizationService } from '../../../services/todo-visualization.service';
import { mapWorkspacePath } from '../../../utils/workspace-path';

describe('Advanced Todo Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mapWorkspacePath).mockImplementation((path) => path);
  });

  describe('groupIndependentTodosActivity', () => {
    it('should group independent todos', async () => {
      const mockGroups = [
        {
          todos: [
            { id: 'todo-1', title: 'Todo 1', priority: 'high' },
            { id: 'todo-2', title: 'Todo 2', priority: 'medium' },
          ],
          canProcessInParallel: true,
          reason: 'No shared file dependencies',
        },
      ];

      vi.mocked(todoParallelService.groupIndependentTodos).mockResolvedValue(mockGroups as any);

      const result = await groupIndependentTodosActivity('/workspace', 'task-123');

      expect(result).toHaveLength(1);
      expect(result[0].canProcessInParallel).toBe(true);
      expect(result[0].todos).toHaveLength(2);
    });

    it('should handle dependent todos', async () => {
      const mockGroups = [
        {
          todos: [{ id: 'todo-1', title: 'Todo 1', priority: 'high' }],
          canProcessInParallel: false,
          reason: 'Has dependencies on other todos',
        },
      ];

      vi.mocked(todoParallelService.groupIndependentTodos).mockResolvedValue(mockGroups as any);

      const result = await groupIndependentTodosActivity('/workspace', 'task-1');

      expect(result[0].canProcessInParallel).toBe(false);
      expect(result[0].reason).toContain('dependencies');
    });

    it('should throw on error', async () => {
      vi.mocked(todoParallelService.groupIndependentTodos).mockRejectedValue(
        new Error('Grouping failed')
      );

      await expect(groupIndependentTodosActivity('/workspace', 'task-1')).rejects.toThrow(
        'Failed to group independent todos'
      );
    });
  });

  describe('canProcessTodosInParallelActivity', () => {
    it('should check if todos can be processed in parallel', async () => {
      vi.mocked(todoParallelService.canProcessInParallel).mockResolvedValue(true);

      const result = await canProcessTodosInParallelActivity('/workspace', 'todo-1', 'todo-2');

      expect(result.canProcessInParallel).toBe(true);
      expect(todoParallelService.canProcessInParallel).toHaveBeenCalledWith(
        '/workspace',
        'todo-1',
        'todo-2'
      );
    });

    it('should return false for dependent todos', async () => {
      vi.mocked(todoParallelService.canProcessInParallel).mockResolvedValue(false);

      const result = await canProcessTodosInParallelActivity('/workspace', 'todo-1', 'todo-3');

      expect(result.canProcessInParallel).toBe(false);
    });

    it('should throw on error', async () => {
      vi.mocked(todoParallelService.canProcessInParallel).mockRejectedValue(
        new Error('Check failed')
      );

      await expect(
        canProcessTodosInParallelActivity('/workspace', 'todo-1', 'todo-2')
      ).rejects.toThrow('Failed to check parallel processing');
    });
  });

  describe('generateTodoVisualizationActivity', () => {
    it('should generate all visualizations', async () => {
      const mockVisualizations = {
        mermaid: 'graph TD\n  A --> B',
        dot: 'digraph { A -> B }',
        json: '{"nodes": [], "edges": []}',
      };

      vi.mocked(todoVisualizationService.generateVisualizations).mockResolvedValue(
        mockVisualizations
      );

      const result = await generateTodoVisualizationActivity('/workspace', 'task-1', 'all');

      expect(result).toHaveProperty('mermaid');
      expect(result).toHaveProperty('dot');
      expect(result).toHaveProperty('json');
    });

    it('should generate mermaid format only', async () => {
      const mockVisualizations = {
        mermaid: 'graph TD\n  A --> B',
        dot: 'digraph { A -> B }',
        json: '{"nodes": [], "edges": []}',
      };

      vi.mocked(todoVisualizationService.generateVisualizations).mockResolvedValue(
        mockVisualizations
      );

      const result = await generateTodoVisualizationActivity('/workspace', 'task-1', 'mermaid');

      expect(result).toHaveProperty('mermaid');
      expect(result).not.toHaveProperty('dot');
      expect(result).not.toHaveProperty('json');
    });

    it('should generate dot format only', async () => {
      const mockVisualizations = {
        mermaid: 'graph TD\n  A --> B',
        dot: 'digraph { A -> B }',
        json: '{"nodes": [], "edges": []}',
      };

      vi.mocked(todoVisualizationService.generateVisualizations).mockResolvedValue(
        mockVisualizations
      );

      const result = await generateTodoVisualizationActivity('/workspace', 'task-1', 'dot');

      expect(result).toHaveProperty('dot');
      expect(result).not.toHaveProperty('mermaid');
      expect(result).not.toHaveProperty('json');
    });

    it('should generate json format only', async () => {
      const mockVisualizations = {
        mermaid: 'graph TD\n  A --> B',
        dot: 'digraph { A -> B }',
        json: '{"nodes": [{"id": "A"}], "edges": [{"from": "A", "to": "B"}]}',
      };

      vi.mocked(todoVisualizationService.generateVisualizations).mockResolvedValue(
        mockVisualizations
      );

      const result = await generateTodoVisualizationActivity('/workspace', 'task-1', 'json');

      expect(result).toHaveProperty('json');
      expect(result).not.toHaveProperty('mermaid');
      expect(result).not.toHaveProperty('dot');
    });

    it('should throw on error', async () => {
      vi.mocked(todoVisualizationService.generateVisualizations).mockRejectedValue(
        new Error('Visualization failed')
      );

      await expect(
        generateTodoVisualizationActivity('/workspace', 'task-1', 'all')
      ).rejects.toThrow('Failed to generate visualization');
    });
  });

  describe('Integration scenarios', () => {
    it('should handle multiple independent groups', async () => {
      const mockGroups = [
        {
          todos: [
            { id: 'todo-1', title: 'Group 1 Todo 1', priority: 'high' },
            { id: 'todo-2', title: 'Group 1 Todo 2', priority: 'medium' },
          ],
          canProcessInParallel: true,
          reason: 'Independent work',
        },
        {
          todos: [{ id: 'todo-3', title: 'Group 2 Todo 1', priority: 'low' }],
          canProcessInParallel: false,
          reason: 'Depends on group 1',
        },
      ];

      vi.mocked(todoParallelService.groupIndependentTodos).mockResolvedValue(mockGroups as any);

      const result = await groupIndependentTodosActivity('/workspace', 'task-1');

      expect(result).toHaveLength(2);
      expect(result[0].todos).toHaveLength(2);
      expect(result[1].todos).toHaveLength(1);
    });
  });
});
