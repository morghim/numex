/**
 * Unit Tests for GitHub Discussions module
 * Tests GraphQL command construction and response parsing.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockExecCommand = vi.fn();
const mockWithTempFile = vi.fn();

vi.mock('../../../utils/shell.js', () => ({
  execCommand: (...args: unknown[]) => mockExecCommand(...args),
  escapeShell: (s: string) => `'${s}'`,
}));

vi.mock('../../../utils/temp-file.js', () => ({
  withTempFile: (...args: unknown[]) => mockWithTempFile(...args),
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import {
  getRepositoryId,
  getDiscussionCategoryId,
  getDiscussionNodeId,
  createDiscussion,
  listDiscussionComments,
  postDiscussionComment,
  replyToDiscussionComment,
} from '../discussions.js';

describe('GitHub Discussions module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWithTempFile.mockResolvedValue({ filePath: '/tmp/test-body', cleanup: vi.fn() });
  });

  describe('getRepositoryId', () => {
    it('should fetch repository node ID via GraphQL', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({ data: { repository: { id: 'R_abc123' } } }),
      });
      const id = await getRepositoryId('owner/repo');
      expect(id).toBe('R_abc123');
      expect(mockExecCommand).toHaveBeenCalledTimes(1);
      const call = mockExecCommand.mock.calls[0][0] as string;
      expect(call).toContain('gh api graphql');
      expect(call).toContain('owner');
      expect(call).toContain('repo');
    });
  });

  describe('getDiscussionCategoryId', () => {
    it('should return category ID when category exists', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: {
            repository: {
              discussionCategories: {
                nodes: [
                  { id: 'DC_1', name: 'General' },
                  { id: 'DC_2', name: 'Ideas' },
                ],
              },
            },
          },
        }),
      });
      const id = await getDiscussionCategoryId('owner/repo', 'General');
      expect(id).toBe('DC_1');
    });

    it('should throw when category not found', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: {
            repository: {
              discussionCategories: { nodes: [{ id: 'DC_1', name: 'General' }] },
            },
          },
        }),
      });
      await expect(getDiscussionCategoryId('owner/repo', 'Missing')).rejects.toThrow(
        /category "Missing" not found/i,
      );
    });

    it('should match category name case-insensitively', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: {
            repository: {
              discussionCategories: { nodes: [{ id: 'DC_1', name: 'General' }] },
            },
          },
        }),
      });
      const id = await getDiscussionCategoryId('owner/repo', 'general');
      expect(id).toBe('DC_1');
    });
  });

  describe('getDiscussionNodeId', () => {
    it('should return discussion node ID', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({ data: { repository: { discussion: { id: 'D_xyz' } } } }),
      });
      const id = await getDiscussionNodeId('owner/repo', 42);
      expect(id).toBe('D_xyz');
    });
  });

  describe('createDiscussion', () => {
    it('should create a discussion and return info', async () => {
      // Two calls for getRepositoryId + getDiscussionCategoryId, then one for the mutation
      mockExecCommand
        .mockResolvedValueOnce({ stdout: JSON.stringify({ data: { repository: { id: 'R_1' } } }) })
        .mockResolvedValueOnce({
          stdout: JSON.stringify({
            data: { repository: { discussionCategories: { nodes: [{ id: 'DC_1', name: 'General' }] } } },
          }),
        })
        .mockResolvedValueOnce({
          stdout: JSON.stringify({
            data: {
              createDiscussion: {
                discussion: { number: 99, id: 'D_new', url: 'https://github.com/owner/repo/discussions/99' },
              },
            },
          }),
        });

      const result = await createDiscussion('owner/repo', 'Test', 'Body text', 'General');
      expect(result.number).toBe(99);
      expect(result.nodeId).toBe('D_new');
      expect(result.url).toContain('discussions/99');
    });
  });

  describe('listDiscussionComments', () => {
    it('should return parsed comments with replies', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: {
            repository: {
              discussion: {
                comments: {
                  nodes: [
                    {
                      id: 'C_1',
                      body: 'Top comment',
                      author: { login: 'user1' },
                      replies: {
                        nodes: [{ id: 'C_1R', body: 'Reply', author: { login: 'user2' } }],
                      },
                    },
                  ],
                },
              },
            },
          },
        }),
      });

      const comments = await listDiscussionComments('owner/repo', 42);
      expect(comments).toHaveLength(1);
      expect(comments[0].nodeId).toBe('C_1');
      expect(comments[0].author).toBe('user1');
      expect(comments[0].replies).toHaveLength(1);
      expect(comments[0].replies[0].author).toBe('user2');
    });

    it('should handle null author gracefully', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: {
            repository: {
              discussion: {
                comments: {
                  nodes: [{ id: 'C_1', body: 'Anon', author: null, replies: { nodes: [] } }],
                },
              },
            },
          },
        }),
      });
      const comments = await listDiscussionComments('owner/repo', 1);
      expect(comments[0].author).toBe('unknown');
    });
  });

  describe('postDiscussionComment', () => {
    it('should post comment and return node ID', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: { addDiscussionComment: { comment: { id: 'C_new' } } },
        }),
      });
      const result = await postDiscussionComment('D_xyz', 'Hello');
      expect(result.nodeId).toBe('C_new');
    });
  });

  describe('replyToDiscussionComment', () => {
    it('should reply to a comment and return node ID', async () => {
      mockExecCommand.mockResolvedValue({
        stdout: JSON.stringify({
          data: { addDiscussionComment: { comment: { id: 'R_new' } } },
        }),
      });
      const result = await replyToDiscussionComment('D_xyz', 'Reply body', 'C_target');
      expect(result.nodeId).toBe('R_new');
      const cmd = mockExecCommand.mock.calls[0][0] as string;
      expect(cmd).toContain('--input');
      expect(cmd).toContain('gh api graphql');
    });
  });
});
