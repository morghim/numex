/**
 * Unit Tests for File Activities
 * Tests file operations and snapshot creation
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { promises as fs } from 'fs';
import * as shellUtil from '../../../utils/shell';

// Mock dependencies
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
  promises: {
    mkdir: vi.fn(),
    access: vi.fn(),
    readdir: vi.fn(),
    lstat: vi.fn(),
    symlink: vi.fn(),
    stat: vi.fn(),
    unlink: vi.fn(),
    rm: vi.fn(),
  },
}));

vi.mock('../../../utils/shell', () => ({
  execCommand: vi.fn(),
}));

vi.mock('../../../utils/git-worktree', () => ({
  worktreeExists: vi.fn(),
  removeWorktree: vi.fn(),
}));

vi.mock('../../../config', () => ({
  config: {
    workspacePath: '/test/workspace',
  },
}));

// Import after mocks
import { createWorkspaceSnapshotActivity } from '../file.activities';

describe('File Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createWorkspaceSnapshotActivity', () => {
    it('should create snapshot successfully', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts', 'file2.ts'] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found')); // No .git

      const result = await createWorkspaceSnapshotActivity(
        '/source/path',
        '/dest/path'
      );

      expect(fs.mkdir).toHaveBeenCalledWith('/dest/path', { recursive: true });
      expect(shellUtil.execCommand).toHaveBeenCalled();
      expect(result).toBe('/dest/path');
    });

    it('should copy .git directory if exists', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts'] as any);
      vi.mocked(fs.access).mockResolvedValueOnce(undefined); // .git exists

      await createWorkspaceSnapshotActivity('/source', '/dest');

      expect(shellUtil.execCommand).toHaveBeenCalledTimes(2); // rsync + cp .git
    });

    it('should throw error if no files copied', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue([] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await expect(
        createWorkspaceSnapshotActivity('/source', '/dest')
      ).rejects.toThrow('Snapshot creation failed: no files copied');
    });

    it('should throw error on copy failure', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('Copy failed'));

      await expect(
        createWorkspaceSnapshotActivity('/source', '/dest')
      ).rejects.toThrow('Failed to create workspace snapshot: Copy failed');
    });

    it('should create destination directory', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts'] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await createWorkspaceSnapshotActivity('/source', '/dest');

      expect(fs.mkdir).toHaveBeenCalledWith('/dest', { recursive: true });
    });

    it('should use rsync with correct exclusions', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts'] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await createWorkspaceSnapshotActivity('/source', '/dest');

      const rsyncCall = vi.mocked(shellUtil.execCommand).mock.calls[0][0];
      expect(rsyncCall).toContain('rsync');
      expect(rsyncCall).toContain("--exclude='.git'");
      expect(rsyncCall).toContain("--exclude='node_modules'");
      expect(rsyncCall).toContain("--exclude='.opencode'");
    });

    it('should handle missing .git directory gracefully', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts'] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await expect(
        createWorkspaceSnapshotActivity('/source', '/dest')
      ).resolves.toBe('/dest');

      // Should not throw even if .git doesn't exist
    });

    it('should verify snapshot contains files', async () => {
      vi.mocked(fs.mkdir).mockResolvedValue(undefined);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      vi.mocked(fs.readdir).mockResolvedValue(['file1.ts', 'file2.ts', 'file3.ts'] as any);
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      const result = await createWorkspaceSnapshotActivity('/source', '/dest');

      expect(fs.readdir).toHaveBeenCalledWith('/dest');
      expect(result).toBe('/dest');
    });
  });
});
