/**
 * Unit Tests for GitHub Activities
 * Tests GitHub-related Temporal activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../services/github-cli.service', () => ({
  githubCLI: {
    listProjectItems: vi.fn(),
    updateItemField: vi.fn(),
    createComment: vi.fn(),
    getIssue: vi.fn(),
  },
}));

vi.mock('../../services/github', () => ({
  githubService: {
    postComment: vi.fn(),
    createDraftPullRequest: vi.fn(),
  },
}));

vi.mock('../../services/sync.service', () => ({
  syncService: {
    syncFromGitHub: vi.fn(),
    getSyncState: vi.fn(),
  },
}));

vi.mock('../../services/project.service', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

const mockWorkspaceSnapshot = {
  createPRSnapshot: vi.fn(),
};

vi.mock('../../services/workspace-snapshot', () => ({
  workspaceSnapshot: mockWorkspaceSnapshot,
}));

vi.mock('../../services/workspace-snapshot.js', () => ({
  workspaceSnapshot: mockWorkspaceSnapshot,
}));

vi.mock('../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

vi.mock('../../utils/shell', () => ({
  execCommand: vi.fn(),
  escapeShell: vi.fn((str) => str),
}));

import {
  fetchProjectItems,
  updateProjectItemField,
  createIssueComment,
  createIssueCommentActivity,
  getIssueDetails,
  getIssueDetailsForPromptActivity,
  syncFromGitHubActivity,
  getSyncStateActivity,
  createDraftPullRequestActivity,
  getProjectRepoActivity,
  createPRCheckoutWorktreeActivity,
  getPRDiffLineMapActivity,
  getPRFilesSummaryActivity,
  getPRDetailsActivity,
  getPRDiffWithContextActivity,
} from '../github.activities';
import { githubCLI } from '../../services/github-cli.service';
import { githubService } from '../../services/github';
import { syncService } from '../../services/sync.service';
import { projectService } from '../../services/project.service';
import { execCommand } from '../../utils/shell';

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

  describe('getIssueDetailsForPromptActivity', () => {
    it('should get issue details for prompt', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify({
          title: 'Test Issue',
          body: 'Test body',
          url: 'https://github.com/owner/repo/issues/123',
          number: 123,
        }),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getIssueDetailsForPromptActivity('owner/repo', 123);

      expect(result).toEqual({
        title: 'Test Issue',
        body: 'Test body',
        url: 'https://github.com/owner/repo/issues/123',
      });
    });

    it('should handle error and return defaults', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('Command failed'));

      const result = await getIssueDetailsForPromptActivity('owner/repo', 123);

      expect(result).toEqual({
        title: 'Issue #123',
        body: '',
      });
    });
  });

  describe('syncFromGitHubActivity', () => {
    it('should sync from GitHub', async () => {
      vi.mocked(syncService.syncFromGitHub).mockResolvedValue({ synced: true } as any);

      const result = await syncFromGitHubActivity('/workspace');

      expect(result).toEqual({ synced: true });
    });

    it('should throw on error', async () => {
      vi.mocked(syncService.syncFromGitHub).mockRejectedValue(new Error('Sync failed'));

      await expect(syncFromGitHubActivity('/workspace')).rejects.toThrow('Failed to sync from GitHub');
    });
  });

  describe('getSyncStateActivity', () => {
    it('should get sync state', async () => {
      vi.mocked(syncService.getSyncState).mockResolvedValue({ state: 'synced' } as any);

      const result = await getSyncStateActivity('/workspace');

      expect(result).toEqual({ state: 'synced' });
    });

    it('should throw on error', async () => {
      vi.mocked(syncService.getSyncState).mockRejectedValue(new Error('Get state failed'));

      await expect(getSyncStateActivity('/workspace')).rejects.toThrow('Failed to get sync state');
    });
  });

  describe('createDraftPullRequestActivity', () => {
    it('should create draft pull request', async () => {
      vi.mocked(githubService.createDraftPullRequest).mockResolvedValue({
        number: 456,
        url: 'https://github.com/owner/repo/pull/456',
        title: 'Draft PR',
      });

      const result = await createDraftPullRequestActivity('owner/repo', 123, '/workspace', {
        title: 'Draft PR',
      });

      expect(result).toEqual({
        number: 456,
        url: 'https://github.com/owner/repo/pull/456',
        title: 'Draft PR',
      });
    });

    it('should return null when no changes', async () => {
      vi.mocked(githubService.createDraftPullRequest).mockResolvedValue(null);

      const result = await createDraftPullRequestActivity('owner/repo', 123, '/workspace');

      expect(result).toBeNull();
    });

    it('should throw on error', async () => {
      vi.mocked(githubService.createDraftPullRequest).mockRejectedValue(new Error('PR creation failed'));

      await expect(
        createDraftPullRequestActivity('owner/repo', 123, '/workspace')
      ).rejects.toThrow('Failed to create draft pull request');
    });
  });

  describe('getProjectRepoActivity', () => {
    it('should get project repo', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: {
          id: 'project-1',
          githubRepo: 'owner/repo',
        },
      } as any);

      const result = await getProjectRepoActivity('/workspace');

      expect(result).toBe('owner/repo');
    });

    it('should return null when no project', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

      const result = await getProjectRepoActivity('/workspace');

      expect(result).toBeNull();
    });

    it('should return null when no github repo', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: {
          id: 'project-1',
          githubRepo: null,
        },
      } as any);

      const result = await getProjectRepoActivity('/workspace');

      expect(result).toBeNull();
    });
  });

  describe('getPRFilesSummaryActivity', () => {
    it('should get PR files summary', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([
          {
            filename: 'file1.ts',
            additions: 10,
            deletions: 5,
            status: 'modified',
          },
          {
            filename: 'file2.ts',
            additions: 20,
            deletions: 2,
            status: 'added',
          },
        ]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRFilesSummaryActivity('owner/repo', 123);

      expect(result).toEqual({
        totalFiles: 2,
        totalAdditions: 30,
        totalDeletions: 7,
        files: [
          {
            filename: 'file1.ts',
            additions: 10,
            deletions: 5,
            status: 'modified',
          },
          {
            filename: 'file2.ts',
            additions: 20,
            deletions: 2,
            status: 'added',
          },
        ],
      });
    });

    it('should handle empty files', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRFilesSummaryActivity('owner/repo', 123);

      expect(result).toEqual({
        totalFiles: 0,
        totalAdditions: 0,
        totalDeletions: 0,
        files: [],
      });
    });

    it('should throw on error', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('API error'));

      await expect(getPRFilesSummaryActivity('owner/repo', 123)).rejects.toThrow(
        'Failed to get PR files summary'
      );
    });
  });

  describe('getPRDetailsActivity', () => {
    it('should get PR details', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify({
          title: 'Test PR',
          body: 'PR body',
          url: 'https://github.com/owner/repo/pull/123',
          number: 123,
        }),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDetailsActivity('owner/repo', 123);

      expect(result).toEqual({
        title: 'Test PR',
        body: 'PR body',
        url: 'https://github.com/owner/repo/pull/123',
      });
    });

    it('should handle error and return defaults', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('Command failed'));

      const result = await getPRDetailsActivity('owner/repo', 123);

      expect(result).toEqual({
        title: 'PR #123',
        body: '',
      });
    });
  });

  describe('createPRCheckoutWorktreeActivity', () => {
    it('should create PR checkout worktree', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify({
          headRefName: 'feature-branch',
          headRepository: { nameWithOwner: 'owner/repo' },
        }),
        stderr: '',
        exitCode: 0,
      } as any);
      vi.mocked(mockWorkspaceSnapshot.createPRSnapshot).mockResolvedValue('/tmp/snapshot-123');

      const result = await createPRCheckoutWorktreeActivity('owner/repo', 456);

      expect(execCommand).toHaveBeenCalledWith(
        'gh pr view 456 --repo owner/repo --json headRefName,headRepository'
      );
      expect(mockWorkspaceSnapshot.createPRSnapshot).toHaveBeenCalledWith(
        'owner/repo',
        456,
        'feature-branch',
        'origin'
      );
      expect(result).toBe('/tmp/snapshot-123');
    });

    it('should handle fork repositories', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify({
          headRefName: 'feature-branch',
          headRepository: { nameWithOwner: 'fork-owner/repo' },
        }),
        stderr: '',
        exitCode: 0,
      } as any);
      vi.mocked(mockWorkspaceSnapshot.createPRSnapshot).mockResolvedValue('/tmp/snapshot-456');

      await createPRCheckoutWorktreeActivity('owner/repo', 789);

      expect(mockWorkspaceSnapshot.createPRSnapshot).toHaveBeenCalledWith(
        'owner/repo',
        789,
        'feature-branch',
        'fork-owner'
      );
    });

    it('should throw on error', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('PR not found'));

      await expect(createPRCheckoutWorktreeActivity('owner/repo', 999)).rejects.toThrow(
        'Failed to create PR checkout worktree'
      );
    });
  });

  describe('getPRDiffLineMapActivity', () => {
    it('should get PR diff line map', async () => {
      const mockPatch = `@@ -10,5 +10,7 @@
 unchanged line
-old line
+new line 1
+new line 2
 unchanged line`;
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([
          {
            filename: 'file1.ts',
            patch: mockPatch,
          },
          {
            filename: 'file2.ts',
            patch: null, // binary file
          },
        ]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffLineMapActivity('owner/repo', 123);

      expect(result).toBeInstanceOf(Map);
      expect(result.has('file1.ts')).toBe(true);
      expect(result.get('file1.ts')).toBeInstanceOf(Set);
      expect(result.get('file1.ts')?.has(11)).toBe(true); // new line 1
      expect(result.get('file1.ts')?.has(12)).toBe(true); // new line 2
      expect(result.has('file2.ts')).toBe(false); // binary file skipped
    });

    it('should handle empty files', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffLineMapActivity('owner/repo', 123);

      expect(result.size).toBe(0);
    });

    it('should handle files without patch', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([
          {
            filename: 'file1.ts',
            patch: null,
          },
        ]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffLineMapActivity('owner/repo', 123);

      expect(result.size).toBe(0);
    });

    it('should throw on error', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('API error'));

      await expect(getPRDiffLineMapActivity('owner/repo', 123)).rejects.toThrow(
        'Failed to get PR diff line map'
      );
    });
  });

  describe('getPRDiffWithContextActivity', () => {
    it('should get PR diff with context', async () => {
      const mockPatch = `@@ -10,5 +10,7 @@
 context before 1
 context before 2
-old line
+new line
 context after 1
 context after 2`;
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([
          {
            filename: 'file1.ts',
            patch: mockPatch,
            additions: 1,
            deletions: 1,
          },
        ]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffWithContextActivity('owner/repo', 123, 2);

      expect(result).toBeInstanceOf(Map);
      expect(result.has('file1.ts')).toBe(true);
      const changes = result.get('file1.ts');
      expect(changes).toBeDefined();
      expect(changes?.length).toBeGreaterThan(0);
      if (changes && changes.length > 0) {
        const change = changes[0];
        expect(change.changeType).toBe('modified');
        expect(change.newLineNumber).toBeDefined();
        expect(change.contextBefore.length).toBeGreaterThan(0);
        expect(change.contextAfter.length).toBeGreaterThan(0);
      }
    });

    it('should handle default context lines', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([
          {
            filename: 'file1.ts',
            patch: '@@ -1,1 +1,1 @@\n-old\n+new',
            additions: 1,
            deletions: 1,
          },
        ]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffWithContextActivity('owner/repo', 123);

      expect(result.size).toBe(1);
    });

    it('should handle empty files', async () => {
      vi.mocked(execCommand).mockResolvedValue({
        stdout: JSON.stringify([]),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await getPRDiffWithContextActivity('owner/repo', 123);

      expect(result.size).toBe(0);
    });

    it('should throw on error', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('API error'));

      await expect(getPRDiffWithContextActivity('owner/repo', 123)).rejects.toThrow(
        'Failed to get PR diff with context'
      );
    });
  });
});
