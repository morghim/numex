/**
 * Unit Tests for Workspace Path Utilities
 * Tests workspace path mapping for Docker environments
 */

import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mapWorkspacePath, isDockerEnvironment, resolveWorkspacePath } from '../workspace-path';
import { existsSync, accessSync, constants } from 'fs';

// Mock fs functions
vi.mock('fs', () => ({
  existsSync: vi.fn(),
  accessSync: vi.fn(),
  constants: { W_OK: 2 },
}));

describe('Workspace Path Utilities', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Clear environment variables that affect path mapping
    delete process.env.WORKSPACE_PATH;
    delete process.env.DOCKER_CONTAINER;
    delete process.env.CONTAINER;
    delete process.env.WORKSPACES_DIR;
    // Reset mocks
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('isDockerEnvironment', () => {
    it('should return true when WORKSPACE_PATH env var is set', () => {
      process.env.WORKSPACE_PATH = '/workspace';
      expect(isDockerEnvironment()).toBe(true);
    });

    it('should return true when DOCKER_CONTAINER env var is true', () => {
      process.env.DOCKER_CONTAINER = 'true';
      expect(isDockerEnvironment()).toBe(true);
    });

    it('should return true when CONTAINER env var is true', () => {
      process.env.CONTAINER = 'true';
      expect(isDockerEnvironment()).toBe(true);
    });

    it('should return true when .dockerenv file exists', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(accessSync).mockImplementation(() => {
        throw new Error('Not accessible');
      });

      expect(isDockerEnvironment()).toBe(true);
      expect(existsSync).toHaveBeenCalledWith('/.dockerenv');
    });

    it('should return true when /workspace is writable', () => {
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(accessSync).mockImplementation(() => {
        // Does not throw = accessible
      });

      expect(isDockerEnvironment()).toBe(true);
      expect(accessSync).toHaveBeenCalledWith('/workspace', constants.W_OK);
    });

    it('should return false when no Docker indicators present', () => {
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(accessSync).mockImplementation(() => {
        throw new Error('Not accessible');
      });

      expect(isDockerEnvironment()).toBe(false);
    });

    it('should prioritize WORKSPACE_PATH env var', () => {
      process.env.WORKSPACE_PATH = '/custom/workspace';
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(accessSync).mockImplementation(() => {
        throw new Error('Not accessible');
      });

      expect(isDockerEnvironment()).toBe(true);
    });
  });

  describe('mapWorkspacePath', () => {
    describe('with WORKSPACE_PATH environment variable', () => {
      it('should use WORKSPACE_PATH when set', () => {
        process.env.WORKSPACE_PATH = '/custom/workspace';
        const result = mapWorkspacePath('/any/path');
        expect(result).toBe('/custom/workspace');
      });

      it('should preserve explicit /workspaces path even when WORKSPACE_PATH is set', () => {
        process.env.WORKSPACE_PATH = '/override';
        const result = mapWorkspacePath('/workspaces/project-a');
        expect(result).toBe('/workspaces/project-a');
      });

      it('should preserve explicit WORKSPACES_DIR path when WORKSPACE_PATH is set', () => {
        process.env.WORKSPACE_PATH = '/override';
        process.env.WORKSPACES_DIR = '/custom-workspaces';
        const result = mapWorkspacePath('/custom-workspaces/repo-a');
        expect(result).toBe('/custom-workspaces/repo-a');
      });

      it('should override any other mapping when WORKSPACE_PATH is set', () => {
        process.env.WORKSPACE_PATH = '/override';
        const result = mapWorkspacePath('/home/github/project-a');
        expect(result).toBe('/override');
      });
    });

    describe('without Docker environment', () => {
      beforeEach(() => {
        vi.mocked(existsSync).mockReturnValue(false);
        vi.mocked(accessSync).mockImplementation(() => {
          throw new Error('Not accessible');
        });
      });

      it('should return original path when not in Docker', () => {
        const path = '/some/host/path';
        const result = mapWorkspacePath(path);
        expect(result).toBe(path);
      });

      it('should not apply mappings on host', () => {
        const path = '/home/github/project-a';
        const result = mapWorkspacePath(path);
        expect(result).toBe(path);
      });
    });

    describe('in Docker environment', () => {
      beforeEach(() => {
        // Simulate Docker environment with .dockerenv file
        vi.mocked(existsSync).mockReturnValue(true);
        process.env.WORKSPACES_DIR = '/workspaces';
      });

      it('should preserve explicit container workspace path', () => {
        const result = mapWorkspacePath('/workspaces/project-a');
        expect(result).toBe('/workspaces/project-a');
      });

      it('should map local workspaces directory into configured workspaces dir', () => {
        const result = mapWorkspacePath(path.join(process.cwd(), 'workspaces', 'project-a'));
        expect(result).toBe('/workspaces/project-a');
      });

      it('should map host path containing workspaces segment to configured workspaces dir', () => {
        const result = mapWorkspacePath('/tmp/some-parent/workspaces/project-a/src');
        expect(result).toBe('/workspaces/project-a');
      });

      it('should return original path when no mapping matches', () => {
        const unmappedPath = '/some/other/path';
        const result = mapWorkspacePath(unmappedPath);
        expect(result).toBe(unmappedPath);
      });

      it('should return root path when given root (extractRepoName returns null)', () => {
        const result = mapWorkspacePath('/');
        expect(result).toBe(path.normalize('/'));
      });

      it('should return original path when no generic workspace mapping can be inferred', () => {
        const result = mapWorkspacePath('/tmp/standalone-project');
        expect(result).toBe('/tmp/standalone-project');
      });
    });

    describe('edge cases', () => {
      beforeEach(() => {
        vi.mocked(existsSync).mockReturnValue(true); // Docker env
      });

      it('should throw when workspacePath is not a string', () => {
        expect(() => mapWorkspacePath(null as any)).toThrow('Invalid workspace path: must be a non-empty string');
        expect(() => mapWorkspacePath(undefined as any)).toThrow('Invalid workspace path: must be a non-empty string');
        expect(() => mapWorkspacePath(123 as any)).toThrow('Invalid workspace path: must be a non-empty string');
      });

      it('should handle empty string', () => {
        const result = mapWorkspacePath('');
        expect(result).toBe('');
      });

      it('should handle relative paths without workspaces prefix', () => {
        const relativePath = './some/relative/path';
        const result = mapWorkspacePath(relativePath);
        expect(result).toBe('some/relative/path');
      });

      it('should map paths with multiple segments after workspace repo name', () => {
        const complexPath = '/home/github/opencode-github-bridge/workspaces/project-a/src/components/Button.tsx';
        const result = mapWorkspacePath(complexPath);
        expect(result).toBe('/workspaces/project-a');
      });
    });

    describe('priority order', () => {
      it('should check WORKSPACE_PATH before Docker detection', () => {
        process.env.WORKSPACE_PATH = '/priority/workspace';
        vi.mocked(existsSync).mockReturnValue(true); // Simulate Docker

        const result = mapWorkspacePath('/home/github/project-a');
        expect(result).toBe('/priority/workspace');
      });

      it('should apply generic Docker mappings when WORKSPACE_PATH is not set', () => {
        delete process.env.WORKSPACE_PATH;
        process.env.WORKSPACES_DIR = '/workspaces';
        vi.mocked(existsSync).mockReturnValue(true); // Simulate Docker

        const result = mapWorkspacePath(path.join(process.cwd(), 'workspaces', 'project-a'));
        expect(result).toBe('/workspaces/project-a');
      });
    });
  });

  describe('resolveWorkspacePath', () => {
    it('should resolve relative path to absolute', () => {
      const result = resolveWorkspacePath('./workspaces/my-project');
      expect(path.isAbsolute(result)).toBe(true);
      expect(result).toMatch(/workspaces[/\\]my-project$/);
    });

    it('should normalize path', () => {
      const result = resolveWorkspacePath(process.cwd() + '/foo/../bar');
      expect(result).toBe(path.normalize(path.resolve(process.cwd(), 'bar')));
    });

    it('should throw on empty string', () => {
      expect(() => resolveWorkspacePath('')).toThrow('Invalid workspace path');
    });

    it('should throw on invalid input', () => {
      expect(() => resolveWorkspacePath((null as any))).toThrow('Invalid workspace path');
      expect(() => resolveWorkspacePath((undefined as any))).toThrow('Invalid workspace path');
    });

    it('should produce same result for equivalent paths', () => {
      const base = process.cwd();
      const a = resolveWorkspacePath(base + '/workspaces/a');
      const b = resolveWorkspacePath('./workspaces/a');
      expect(a).toBe(b);
    });
  });
});
