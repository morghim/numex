/**
 * Unit Tests for Knowledge Base Activities
 * Tests knowledge base operations
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { knowledgeBaseService } from '../../../services/knowledge-base.service';
import * as workspacePathUtil from '../../../utils/workspace-path';

// Mock dependencies
vi.mock('../../../services/knowledge-base.service', () => ({
  knowledgeBaseService: {
    addEntry: vi.fn(),
    getEntriesByTask: vi.fn(),
    getTaskContext: vi.fn(),
    searchEntries: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

// Import after mocks
import {
  addKnowledgeEntryActivity,
  getKnowledgeEntriesForTaskActivity,
  getTaskContextActivity,
  searchKnowledgeActivity,
} from '../knowledge-base.activities';

describe('Knowledge Base Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workspacePathUtil.mapWorkspacePath).mockImplementation((path) => path);
  });

  describe('addKnowledgeEntryActivity', () => {
    it('should add knowledge entry successfully', async () => {
      const mockEntry = {
        id: 'kb-1',
        taskId: 'task-1',
        contentType: 'solution',
        content: 'Implementation details',
      };

      vi.mocked(knowledgeBaseService.addEntry).mockResolvedValue(mockEntry);

      const input = {
        taskId: 'task-1',
        projectId: 'proj-1',
        contentType: 'solution' as const,
        content: 'Implementation details',
      };

      const result = await addKnowledgeEntryActivity('/workspace', input);

      expect(knowledgeBaseService.addEntry).toHaveBeenCalledWith('/workspace', input);
      expect(result).toEqual(mockEntry);
    });

    it('should throw error on failure', async () => {
      vi.mocked(knowledgeBaseService.addEntry).mockRejectedValue(new Error('Add failed'));

      const input = {
        taskId: 'task-1',
        projectId: 'proj-1',
        contentType: 'solution' as const,
        content: 'Test',
      };

      await expect(
        addKnowledgeEntryActivity('/workspace', input)
      ).rejects.toThrow('Failed to add knowledge entry: Add failed');
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(knowledgeBaseService.addEntry).mockResolvedValue({} as any);

      const input = {
        taskId: 'task-1',
        projectId: 'proj-1',
        contentType: 'solution' as const,
        content: 'Test',
      };

      await addKnowledgeEntryActivity('/original/workspace', input);

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(knowledgeBaseService.addEntry).toHaveBeenCalledWith('/mapped/workspace', input);
    });
  });

  describe('getKnowledgeEntriesForTaskActivity', () => {
    it('should get entries for task', async () => {
      const mockEntries = [
        { id: 'kb-1', contentType: 'solution', content: 'Solution 1' },
        { id: 'kb-2', contentType: 'error', content: 'Error log' },
      ];

      vi.mocked(knowledgeBaseService.getEntriesByTask).mockResolvedValue(mockEntries);

      const result = await getKnowledgeEntriesForTaskActivity('/workspace', 'task-1');

      expect(knowledgeBaseService.getEntriesByTask).toHaveBeenCalledWith('/workspace', 'task-1');
      expect(result).toEqual(mockEntries);
    });

    it('should throw error on failure', async () => {
      vi.mocked(knowledgeBaseService.getEntriesByTask).mockRejectedValue(
        new Error('Get failed')
      );

      await expect(
        getKnowledgeEntriesForTaskActivity('/workspace', 'task-1')
      ).rejects.toThrow('Failed to get knowledge entries: Get failed');
    });
  });

  describe('getTaskContextActivity', () => {
    it('should get task context successfully', async () => {
      const mockContext = [
        { id: 'kb-1', content: 'Relevant info 1' },
        { id: 'kb-2', content: 'Relevant info 2' },
      ];

      vi.mocked(knowledgeBaseService.getTaskContext).mockResolvedValue(mockContext);

      const result = await getTaskContextActivity('/workspace', 'task-1');

      expect(knowledgeBaseService.getTaskContext).toHaveBeenCalledWith('/workspace', 'task-1');
      expect(result).toEqual(mockContext);
    });

    it('should throw error on failure', async () => {
      vi.mocked(knowledgeBaseService.getTaskContext).mockRejectedValue(
        new Error('Context load failed')
      );

      await expect(
        getTaskContextActivity('/workspace', 'task-1')
      ).rejects.toThrow('Failed to get task context: Context load failed');
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(knowledgeBaseService.getTaskContext).mockResolvedValue([]);

      await getTaskContextActivity('/original/workspace', 'task-1');

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(knowledgeBaseService.getTaskContext).toHaveBeenCalledWith('/mapped/workspace', 'task-1');
    });
  });

  describe('searchKnowledgeActivity', () => {
    it('should search knowledge base', async () => {
      const mockResults = [
        { id: 'kb-1', content: 'Search result 1' },
        { id: 'kb-2', content: 'Search result 2' },
      ];

      vi.mocked(knowledgeBaseService.searchEntries).mockResolvedValue(mockResults);

      const result = await searchKnowledgeActivity('/workspace', 'TypeScript');

      expect(knowledgeBaseService.searchEntries).toHaveBeenCalledWith(
        '/workspace',
        'TypeScript',
        undefined
      );
      expect(result).toEqual(mockResults);
    });

    it('should search with content type filter', async () => {
      const mockResults = [{ id: 'kb-1', contentType: 'solution', content: 'Solution' }];

      vi.mocked(knowledgeBaseService.searchEntries).mockResolvedValue(mockResults);

      const result = await searchKnowledgeActivity('/workspace', 'error fix', 'solution');

      expect(knowledgeBaseService.searchEntries).toHaveBeenCalledWith(
        '/workspace',
        'error fix',
        'solution'
      );
      expect(result).toEqual(mockResults);
    });

    it('should throw error on search failure', async () => {
      vi.mocked(knowledgeBaseService.searchEntries).mockRejectedValue(
        new Error('Search failed')
      );

      await expect(
        searchKnowledgeActivity('/workspace', 'query')
      ).rejects.toThrow('Failed to search knowledge: Search failed');
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(knowledgeBaseService.searchEntries).mockResolvedValue([]);

      await searchKnowledgeActivity('/original/workspace', 'query');

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(knowledgeBaseService.searchEntries).toHaveBeenCalledWith(
        '/mapped/workspace',
        'query',
        undefined
      );
    });
  });
});
