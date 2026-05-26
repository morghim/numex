/**
 * Unit Tests for GitHub Activities
 * Tests GitHub-related Temporal activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../../services/github-cli.service.js', () => ({
  githubCLI: {
    listProjectItems: vi.fn(),
    updateItemField: vi.fn(),
    createComment: vi.fn(),
    getIssue: vi.fn(),
  },
}));

vi.mock('../../../services/github.js', () => ({
  githubService: {
    postComment: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path.js', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

import {
  fetchProjectItems,
  updateProjectItemField,
  createIssueComment,
  createIssueCommentActivity,
  getIssueDetails,
} from '../github.activities';
import { githubCLI } from '../../../services/github-cli.service.js';
import { githubService } from '../../../services/github.js';

describe('GitHub Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchProjectItems', () => {
    it('should fetch project items', async () => {
      const mockItems = [
        {
          id: 'item-1',
          content: {
            id: 'issue-1',
            number: 123,
            title: 'Test Issue',
            body: 'Description',
            url: 'https://github.com/owner/repo/issues/123',
          },
          fieldValues: [],
        },
      ];

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems);

      const result = await fetchProjectItems('project-123');

      expect(result).toEqual(mockItems);
      expect(githubCLI.listProjectItems).toHaveBeenCalledWith('project-123');
    });

    it('should throw on error', async () => {
      vi.mocked(githubCLI.listProjectItems).mockRejectedValue(new Error('API error'));

      await expect(fetchProjectItems('project-123')).rejects.toThrow('Failed to fetch project items');
    });
  });

  describe('updateProjectItemField', () => {
    it('should update project item field', async () => {
      vi.mocked(githubCLI.updateItemField).mockResolvedValue(undefined);

      await updateProjectItemField('project-123', 'item-456', 'field-789', 'option-abc');

      expect(githubCLI.updateItemField).toHaveBeenCalledWith(
        'project-123',
        'item-456',
        'field-789',
        'option-abc'
      );
    });

    it('should throw on error', async () => {
      vi.mocked(githubCLI.updateItemField).mockRejectedValue(new Error('Update failed'));

      await expect(
        updateProjectItemField('project-123', 'item-456', 'field-789', 'option-abc')
      ).rejects.toThrow('Failed to update project item');
    });
  });

  describe('createIssueComment', () => {
    it('should create comment using CLI', async () => {
      vi.mocked(githubCLI.createComment).mockResolvedValue(undefined);

      await createIssueComment('owner/repo', 123, 'Test comment');

      expect(githubCLI.createComment).toHaveBeenCalledWith('owner/repo', 123, 'Test comment');
    });

    it('should throw on error', async () => {
      vi.mocked(githubCLI.createComment).mockRejectedValue(new Error('Comment failed'));

      await expect(createIssueComment('owner/repo', 123, 'Test')).rejects.toThrow('Failed to create comment');
    });
  });

  describe('createIssueCommentActivity', () => {
    it('should create comment using service', async () => {
      vi.mocked(githubService.postComment).mockResolvedValue(undefined);

      await createIssueCommentActivity('owner/repo', 456, 'Activity comment');

      expect(githubService.postComment).toHaveBeenCalledWith('owner/repo', 456, 'Activity comment');
    });

    it('should throw on error', async () => {
      vi.mocked(githubService.postComment).mockRejectedValue(new Error('Service error'));

      await expect(createIssueCommentActivity('owner/repo', 456, 'Test')).rejects.toThrow(
        'Failed to create comment'
      );
    });
  });

  describe('getIssueDetails', () => {
    it('should get issue details', async () => {
      const mockIssue = {
        number: 789,
        title: 'Bug Report',
        body: 'Bug description',
        state: 'open',
        url: 'https://github.com/owner/repo/issues/789',
      };

      vi.mocked(githubCLI.getIssue).mockResolvedValue(mockIssue);

      const result = await getIssueDetails('owner/repo', 789);

      expect(result).toEqual(mockIssue);
      expect(githubCLI.getIssue).toHaveBeenCalledWith('owner/repo', 789);
    });

    it('should throw on error', async () => {
      vi.mocked(githubCLI.getIssue).mockRejectedValue(new Error('Not found'));

      await expect(getIssueDetails('owner/repo', 999)).rejects.toThrow('Failed to get issue');
    });
  });

  describe('Error handling', () => {
    it('should preserve error messages in fetchProjectItems', async () => {
      vi.mocked(githubCLI.listProjectItems).mockRejectedValue(new Error('Network timeout'));

      await expect(fetchProjectItems('proj-1')).rejects.toThrow('Failed to fetch project items: Network timeout');
    });

    it('should preserve error messages in updateProjectItemField', async () => {
      vi.mocked(githubCLI.updateItemField).mockRejectedValue(new Error('Invalid field'));

      await expect(
        updateProjectItemField('proj-1', 'item-1', 'field-1', 'opt-1')
      ).rejects.toThrow('Failed to update project item: Invalid field');
    });

    it('should preserve error messages in createIssueComment', async () => {
      vi.mocked(githubCLI.createComment).mockRejectedValue(new Error('Permission denied'));

      await expect(createIssueComment('owner/repo', 1, 'Comment')).rejects.toThrow(
        'Failed to create comment: Permission denied'
      );
    });
  });

  describe('Integration scenarios', () => {
    it('should handle multiple project items', async () => {
      const mockItems = [
        {
          id: 'item-1',
          content: {
            id: 'issue-1',
            number: 1,
            title: 'First',
            body: 'First issue',
            url: 'https://github.com/owner/repo/issues/1',
          },
          fieldValues: [],
        },
        {
          id: 'item-2',
          content: {
            id: 'issue-2',
            number: 2,
            title: 'Second',
            body: 'Second issue',
            url: 'https://github.com/owner/repo/issues/2',
          },
          fieldValues: [],
        },
      ];

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems);

      const result = await fetchProjectItems('project-1');

      expect(result).toHaveLength(2);
      expect(result[0].content.title).toBe('First');
      expect(result[1].content.title).toBe('Second');
    });

    it('should handle empty project items', async () => {
      vi.mocked(githubCLI.listProjectItems).mockResolvedValue([]);

      const result = await fetchProjectItems('empty-project');

      expect(result).toHaveLength(0);
    });
  });
});
