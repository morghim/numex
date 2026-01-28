/**
 * Unit Tests for Workspace Permissions Service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WorkspacePermissionsService } from '../workspace-permissions.js';
import { execCommand } from '../../utils/shell.js';
import { promises as fs } from 'fs';

// Mock dependencies
vi.mock('../../utils/shell.js', () => ({
  execCommand: vi.fn(),
}));

vi.mock('fs', async () => {
  const actual = await vi.importActual('fs');
  return {
    ...actual,
    promises: {
      access: vi.fn(),
      writeFile: vi.fn(),
      unlink: vi.fn(),
    },
  };
});

describe('WorkspacePermissionsService', () => {
  let service: WorkspacePermissionsService;
  const mockWorkspacePath = '/test/workspace';

  beforeEach(() => {
    service = new WorkspacePermissionsService();
    vi.clearAllMocks();
    process.env.USER = 'testuser';
  });

  describe('setWorkspacePermissions', () => {
    it('should set workspace permissions successfully', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found')); // .git doesn't exist

      await service.setWorkspacePermissions(mockWorkspacePath);

      expect(execCommand).toHaveBeenCalled();
      const calls = vi.mocked(execCommand).mock.calls;
      expect(calls.length).toBeGreaterThan(0);
    });

    it('should use specified owner', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await service.setWorkspacePermissions(mockWorkspacePath, 'custom-owner');

      const chownCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('chown')
      );
      expect(chownCall).toBeDefined();
      expect(chownCall?.[0]).toContain('custom-owner');
    });

    it('should use current user when owner not specified', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await service.setWorkspacePermissions(mockWorkspacePath);

      const chownCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('chown')
      );
      expect(chownCall).toBeDefined();
      expect(chownCall?.[0]).toContain('testuser');
    });

    it('should continue on chown failure', async () => {
      vi.mocked(execCommand)
        .mockRejectedValueOnce(new Error('Permission denied')) // chown fails
        .mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await expect(service.setWorkspacePermissions(mockWorkspacePath)).resolves.not.toThrow();

      // Should still attempt other permission commands
      expect(execCommand).toHaveBeenCalled();
    });

    it('should set directory permissions', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await service.setWorkspacePermissions(mockWorkspacePath);

      const dirPermsCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('find') && call[0].includes('-type d')
      );
      expect(dirPermsCall).toBeDefined();
      expect(dirPermsCall?.[0]).toContain('chmod 755');
    });

    it('should set file permissions', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await service.setWorkspacePermissions(mockWorkspacePath);

      const filePermsCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('find') && call[0].includes('-type f') && !call[0].includes('perm')
      );
      expect(filePermsCall).toBeDefined();
      expect(filePermsCall?.[0]).toContain('chmod 644');
    });

    it('should set executable permissions for scripts', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));

      await service.setWorkspacePermissions(mockWorkspacePath);

      const execPermsCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('chmod +x')
      );
      expect(execPermsCall).toBeDefined();
    });

    it('should set .git directory permissions if exists', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockResolvedValue(undefined); // .git exists

      await service.setWorkspacePermissions(mockWorkspacePath);

      const gitPermsCall = vi.mocked(execCommand).mock.calls.find(
        (call) => call[0].includes('.git')
      );
      expect(gitPermsCall).toBeDefined();
    });

    it('should not throw on .git access failure', async () => {
      vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '', code: 0 });
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found')); // .git doesn't exist

      await expect(service.setWorkspacePermissions(mockWorkspacePath)).resolves.not.toThrow();
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(execCommand).mockRejectedValue(new Error('Command failed'));

      // Should not throw
      await expect(service.setWorkspacePermissions(mockWorkspacePath)).resolves.not.toThrow();
    });
  });

  describe('verifyWorkspacePermissions', () => {
    it('should return true when permissions are correct', async () => {
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);
      vi.mocked(fs.unlink).mockResolvedValue(undefined);

      const result = await service.verifyWorkspacePermissions(mockWorkspacePath);

      expect(result).toBe(true);
      expect(fs.access).toHaveBeenCalledWith(mockWorkspacePath, fs.constants.R_OK);
      expect(fs.writeFile).toHaveBeenCalled();
      expect(fs.unlink).toHaveBeenCalled();
    });

    it('should return false when cannot read directory', async () => {
      vi.mocked(fs.access).mockRejectedValue(new Error('Permission denied'));

      const result = await service.verifyWorkspacePermissions(mockWorkspacePath);

      expect(result).toBe(false);
    });

    it('should return false when cannot write to directory', async () => {
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(fs.writeFile).mockRejectedValue(new Error('Permission denied'));

      const result = await service.verifyWorkspacePermissions(mockWorkspacePath);

      expect(result).toBe(false);
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(fs.access).mockRejectedValue(new Error('Unexpected error'));

      const result = await service.verifyWorkspacePermissions(mockWorkspacePath);

      expect(result).toBe(false);
    });
  });

  describe('getRecommendedPermissions', () => {
    it('should return recommended permissions', () => {
      const perms = service.getRecommendedPermissions();

      expect(perms).toHaveProperty('directories', '755');
      expect(perms).toHaveProperty('files', '644');
      expect(perms).toHaveProperty('owner');
    });

    it('should use current user as owner', () => {
      process.env.USER = 'testuser';
      const perms = service.getRecommendedPermissions();

      expect(perms.owner).toBe('testuser');
    });

    it('should use default owner when USER not set', () => {
      delete process.env.USER;
      const perms = service.getRecommendedPermissions();

      expect(perms.owner).toBe('github');
    });
  });
});
