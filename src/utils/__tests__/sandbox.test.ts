/**
 * Unit Tests for Sandbox Utilities
 * Tests execInSandbox, execMaybeInSandbox, and readSandboxOverride
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock shell.ts before importing sandbox
vi.mock('../shell.js', () => ({
  execCommand: vi.fn(),
  escapeShell: (s: string) => `'${String(s).replace(/'/g, `'"'"'`)}'`,
}));

// Mock config
vi.mock('../../config/index.js', () => ({
  config: {
    enableSandboxBuilds: true,
    sandboxNetwork: 'none',
  },
}));

// Mock logger
vi.mock('../logger.js', () => ({
  logger: {
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { execInSandbox, execMaybeInSandbox, readSandboxOverride } from '../sandbox.js';
import { execCommand } from '../shell.js';
import { config } from '../../config/index.js';

const mockedExecCommand = vi.mocked(execCommand);

describe('Sandbox Utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: id -u and id -g succeed
    mockedExecCommand.mockImplementation(async (cmd: string) => {
      if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
      if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
      return { stdout: '', stderr: '' };
    });
  });

  describe('execInSandbox', () => {
    it('should build a docker run command with workspace mounted', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: 'build ok', stderr: '' };
      });

      const result = await execInSandbox({
        image: 'node:20-slim',
        workspacePath: '/tmp/workspace',
        command: 'npm run build',
      });

      expect(result.stdout).toBe('build ok');
      // The last call should be the docker run command
      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('docker run --rm');
      expect(dockerCmd).toContain('-v /tmp/workspace:/app');
      expect(dockerCmd).toContain('-w /app');
      expect(dockerCmd).toContain('--network none');
      expect(dockerCmd).toContain('--user 1000:1000');
      expect(dockerCmd).toContain('node:20-slim');
      expect(dockerCmd).toContain('npm run build');
    });

    it('should use bridge network when allowNetwork is true', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'node:20-slim',
        workspacePath: '/tmp/workspace',
        command: 'npm ci',
        allowNetwork: true,
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('--network bridge');
    });

    it('should pass environment variables with -e flags', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'php:8.2-cli',
        workspacePath: '/tmp/workspace',
        command: 'composer install',
        env: { APP_ENV: 'test', DEBUG: '1' },
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('-e APP_ENV=test');
      expect(dockerCmd).toContain('-e DEBUG=1');
    });

    it('should pass timeoutMs to execCommand', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'node:20-slim',
        workspacePath: '/tmp/workspace',
        command: 'npm test',
        timeoutMs: 60000,
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const opts = lastCall[1] as { timeoutMs?: number };
      expect(opts.timeoutMs).toBe(60000);
    });

    it('should skip --user flag if id command fails', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') throw new Error('not found');
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'node:20-slim',
        workspacePath: '/tmp/workspace',
        command: 'echo hello',
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).not.toContain('--user');
    });

    it('should use options.network when allowNetwork is false', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'node:20-slim',
        workspacePath: '/tmp/workspace',
        command: 'echo hi',
        allowNetwork: false,
        network: 'host',
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('--network host');
    });

    it('should use config.sandboxNetwork when allowNetwork false and no network option', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'alpine:3',
        workspacePath: '/tmp/ws',
        command: 'echo ok',
        allowNetwork: false,
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('--network none');
    });

    it('should use default none when allowNetwork false, no network option, and config.sandboxNetwork undefined', async () => {
      const orig = (config as any).sandboxNetwork;
      (config as any).sandboxNetwork = undefined;
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execInSandbox({
        image: 'alpine:3',
        workspacePath: '/tmp/ws',
        command: 'echo ok',
        allowNetwork: false,
      });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('--network none');
      (config as any).sandboxNetwork = orig;
    });
  });

  describe('execMaybeInSandbox', () => {
    it('should run on host when enableSandboxBuilds is false', async () => {
      (config as any).enableSandboxBuilds = false;
      mockedExecCommand.mockResolvedValue({ stdout: 'host ok', stderr: '' });

      const result = await execMaybeInSandbox('npm run build', '/tmp/ws', 'node:20-slim');

      expect(result.stdout).toBe('host ok');
      expect(mockedExecCommand).toHaveBeenCalledWith('npm run build', {
        cwd: '/tmp/ws',
        timeoutMs: undefined,
      });

      (config as any).enableSandboxBuilds = true;
    });

    it('should run on host when dockerImage is null', async () => {
      mockedExecCommand.mockResolvedValue({ stdout: 'host ok', stderr: '' });

      const result = await execMaybeInSandbox('make build', '/tmp/ws', null);

      expect(result.stdout).toBe('host ok');
      expect(mockedExecCommand).toHaveBeenCalledWith('make build', {
        cwd: '/tmp/ws',
        timeoutMs: undefined,
      });
    });

    it('should run in sandbox when enabled and image provided', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: 'sandbox ok', stderr: '' };
      });

      const result = await execMaybeInSandbox('npm run build', '/tmp/ws', 'node:20-slim');

      expect(result.stdout).toBe('sandbox ok');
      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('docker run');
      expect(dockerCmd).toContain('node:20-slim');
    });

    it('should pass allowNetwork through to execInSandbox', async () => {
      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: '', stderr: '' };
      });

      await execMaybeInSandbox('npm ci', '/tmp/ws', 'node:20-slim', { allowNetwork: true });

      const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
      const dockerCmd = lastCall[0] as string;
      expect(dockerCmd).toContain('--network bridge');
    });

    it('should use override image and merged env when sandbox.json provides them', async () => {
      const fs = await import('fs');
      const origReadFile = (fs.promises as any).readFile;
      (fs.promises as any).readFile = vi.fn().mockImplementation((p: string) => {
        if (p.includes('sandbox.json')) {
          return Promise.resolve(JSON.stringify({ image: 'override-image:1', env: { FROM_FILE: 'yes' } }));
        }
        return origReadFile.call(fs.promises, p);
      });

      mockedExecCommand.mockImplementation(async (cmd: string) => {
        if (cmd === 'id -u') return { stdout: '1000\n', stderr: '' };
        if (cmd === 'id -g') return { stdout: '1000\n', stderr: '' };
        return { stdout: 'ok', stderr: '' };
      });

      try {
        await execMaybeInSandbox('make build', '/workspace/proj', 'default-image', {
          env: { OPTS: '1' },
        });
        const lastCall = mockedExecCommand.mock.calls[mockedExecCommand.mock.calls.length - 1];
        const dockerCmd = lastCall[0] as string;
        expect(dockerCmd).toContain('override-image:1');
        expect(dockerCmd).toContain('-e FROM_FILE=yes');
        expect(dockerCmd).toContain('-e OPTS=1');
      } finally {
        (fs.promises as any).readFile = origReadFile;
      }
    });
  });

  describe('readSandboxOverride', () => {
    it('should return null when file does not exist', async () => {
      const result = await readSandboxOverride('/nonexistent/path');
      expect(result).toBeNull();
    });

    it('should return override with image and env when sandbox.json is valid', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const origReadFile = (fs.promises as any).readFile;
      (fs.promises as any).readFile = vi.fn().mockImplementation((p: string) => {
        if (p.includes('sandbox.json')) {
          return Promise.resolve(JSON.stringify({ image: 'custom:latest', env: { NODE_ENV: 'test' } }));
        }
        return origReadFile.call(fs.promises, p);
      });

      try {
        const result = await readSandboxOverride('/workspace/with/sandbox');
        expect(result).not.toBeNull();
        expect(result!.image).toBe('custom:latest');
        expect(result!.env).toEqual({ NODE_ENV: 'test' });
      } finally {
        (fs.promises as any).readFile = origReadFile;
      }
    });

    it('should return null when sandbox.json has no image string', async () => {
      const fs = await import('fs');
      const origReadFile = (fs.promises as any).readFile;
      (fs.promises as any).readFile = vi.fn().mockImplementation((p: string) => {
        if (p.includes('sandbox.json')) {
          return Promise.resolve(JSON.stringify({ env: {} }));
        }
        return origReadFile.call(fs.promises, p);
      });

      try {
        const result = await readSandboxOverride('/workspace');
        expect(result).toBeNull();
      } finally {
        (fs.promises as any).readFile = origReadFile;
      }
    });

    it('should return env undefined when env is not an object', async () => {
      const fs = await import('fs');
      const origReadFile = (fs.promises as any).readFile;
      (fs.promises as any).readFile = vi.fn().mockImplementation((p: string) => {
        if (p.includes('sandbox.json')) {
          return Promise.resolve(JSON.stringify({ image: 'img:1', env: 'not-an-object' }));
        }
        return origReadFile.call(fs.promises, p);
      });

      try {
        const result = await readSandboxOverride('/workspace');
        expect(result).not.toBeNull();
        expect(result!.image).toBe('img:1');
        expect(result!.env).toBeUndefined();
      } finally {
        (fs.promises as any).readFile = origReadFile;
      }
    });
  });
});
