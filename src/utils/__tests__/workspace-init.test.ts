/**
 * Unit tests for workspace init command utilities
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getWorkspaceInitCommands,
  parseWorkspaceInitCommandsFromObject,
  runWorkspaceInitCommands,
} from '../workspace-init.js';
import { projectService } from '../../services/project.service.js';
import { execCommandNoShell } from '../shell.js';
import { logger } from '../logger.js';

vi.mock('../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

vi.mock('../shell.js', () => ({
  execCommandNoShell: vi.fn(),
}));

vi.mock('../logger.js', () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('parseWorkspaceInitCommandsFromObject', () => {
  it('returns empty array for null or non-object inputs', () => {
    expect(parseWorkspaceInitCommandsFromObject(null)).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject(42)).toEqual([]);
  });

  it('returns empty array when key is missing', () => {
    expect(parseWorkspaceInitCommandsFromObject({})).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject({ otherKey: 'value' })).toEqual([]);
  });

  it('returns empty array when key is not an array', () => {
    expect(parseWorkspaceInitCommandsFromObject({ workspaceInitCommands: 'nope' })).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject({ workspaceInitCommands: 42 })).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject({ workspaceInitCommands: { cmd: 'npm install' } })).toEqual([]);
  });

  it('keeps valid strings, trims whitespace, and skips invalid entries', () => {
    const input = {
      workspaceInitCommands: [
        'npm install',
        123,
        '  yarn build  ',
        null,
        '',
        '   ',
        'echo hello',
      ],
    };

    expect(parseWorkspaceInitCommandsFromObject(input)).toEqual([
      'npm install',
      'yarn build',
      'echo hello',
    ]);
  });
});

describe('getWorkspaceInitCommands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty array for invalid workspace path', async () => {
    await expect(getWorkspaceInitCommands(undefined)).resolves.toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith('getWorkspaceInitCommands: invalid workspace path');
  });

  it('returns empty array when project is missing or config is absent', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);
    await expect(getWorkspaceInitCommands('/workspace/path')).resolves.toEqual([]);

    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: null },
    } as any);
    await expect(getWorkspaceInitCommands('/workspace/path')).resolves.toEqual([]);
  });

  it('returns empty array when config is invalid JSON', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: { config: '{ bad json' },
    } as any);

    await expect(getWorkspaceInitCommands('/workspace/path')).resolves.toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith('WorkspaceInitCommands: invalid JSON', expect.any(Object));
  });

  it('returns parsed commands when config is valid', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        config: JSON.stringify({ workspaceInitCommands: ['npm install', 'yarn build'] }),
      },
    } as any);

    await expect(getWorkspaceInitCommands('/workspace/path')).resolves.toEqual([
      'npm install',
      'yarn build',
    ]);
  });

  it('returns empty array on project lookup failure', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockRejectedValue(new Error('DB error'));

    await expect(getWorkspaceInitCommands('/workspace/path')).resolves.toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith(
      'WorkspaceInitCommands: error resolving project',
      expect.any(Object)
    );
  });
});

describe('runWorkspaceInitCommands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns true for empty commands', async () => {
    await expect(runWorkspaceInitCommands('/workspace/path', [])).resolves.toBe(true);
    expect(logger.info).toHaveBeenCalledWith('No workspace init commands to run');
  });

  it('runs commands sequentially and returns true on success', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['npm install', 'yarn build'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(true);

    const timeoutMs = 10 * 60 * 1000;

    expect(execCommandNoShell).toHaveBeenNthCalledWith(1, 'npm', ['install'], {
      cwd: '/workspace/path',
      timeoutMs,
    });
    expect(execCommandNoShell).toHaveBeenNthCalledWith(2, 'yarn', ['build'], {
      cwd: '/workspace/path',
      timeoutMs,
    });
    expect(logger.info).toHaveBeenCalledWith('Running 2 workspace init commands', { commands, timeoutMs });
  });

  it('waits for each command to finish before starting the next', async () => {
    let resolveFirst: ((value: { stdout: string; stderr: string }) => void) | undefined;

    const firstPromise = new Promise<{ stdout: string; stderr: string }>(resolve => {
      resolveFirst = resolve;
    });

    vi.mocked(execCommandNoShell)
      .mockReturnValueOnce(firstPromise as Promise<{ stdout: string; stderr: string }>)
      .mockResolvedValueOnce({ stdout: '', stderr: '' });

    const runPromise = runWorkspaceInitCommands('/workspace/path', ['npm install', 'yarn build']);

    await Promise.resolve();
    expect(execCommandNoShell).toHaveBeenCalledTimes(1);

    resolveFirst?.({ stdout: '', stderr: '' });
    await runPromise;

    expect(execCommandNoShell).toHaveBeenCalledTimes(2);
  });

  it('passes custom timeout and logs per-command context', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const timeoutMs = 1234;
    const commands = ['npm install'];
    await expect(
      runWorkspaceInitCommands('/workspace/path', commands, { timeoutMs })
    ).resolves.toBe(true);

    expect(execCommandNoShell).toHaveBeenCalledWith('npm', ['install'], {
      cwd: '/workspace/path',
      timeoutMs,
    });
    expect(logger.info).toHaveBeenCalledWith(
      'Running workspace init command 1/1: npm install',
      {
        cwd: '/workspace/path',
        timeoutMs,
      }
    );
    expect(logger.info).toHaveBeenCalledWith('✅ Workspace init command succeeded: npm install');
  });

  it('preserves backslashes in quoted Windows paths', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['"C:\\Program Files\\Git\\bin\\bash" -lc "echo hi"'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(true);

    expect(execCommandNoShell).toHaveBeenCalledWith('C:\\Program Files\\Git\\bin\\bash', ['-lc', 'echo hi'], {
      cwd: '/workspace/path',
      timeoutMs: 10 * 60 * 1000,
    });
  });

  it('skips empty or whitespace commands before running', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['  ', '', 'npm install', '  yarn build  ', '\n'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(true);

    const timeoutMs = 10 * 60 * 1000;
    expect(execCommandNoShell).toHaveBeenNthCalledWith(1, 'npm', ['install'], {
      cwd: '/workspace/path',
      timeoutMs,
    });
    expect(execCommandNoShell).toHaveBeenNthCalledWith(2, 'yarn', ['build'], {
      cwd: '/workspace/path',
      timeoutMs,
    });
    expect(execCommandNoShell).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith('Running 2 workspace init commands', {
      commands: ['npm install', 'yarn build'],
      timeoutMs,
    });
  });

  it('returns true when all commands are blank after trimming', async () => {
    await expect(runWorkspaceInitCommands('/workspace/path', ['  ', '\n'])).resolves.toBe(true);
    expect(logger.info).toHaveBeenCalledWith('No workspace init commands to run');
  });

  it('returns false when a command fails', async () => {
    vi.mocked(execCommandNoShell)
      .mockResolvedValueOnce({ stdout: '', stderr: '' })
      .mockRejectedValueOnce(new Error('Command failed'));

    const commands = ['npm install', 'yarn build'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(false);

    expect(execCommandNoShell).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith(
      '❌ Workspace init command failed: yarn build',
      { error: 'Command failed' }
    );
  });

  it('logs timeout failures and returns false', async () => {
    vi.useFakeTimers();
    vi.mocked(execCommandNoShell).mockReturnValueOnce(
      new Promise<{ stdout: string; stderr: string }>(() => undefined)
    );

    const runPromise = runWorkspaceInitCommands('/workspace/path', ['npm install'], {
      timeoutMs: 5,
    });

    await vi.runAllTimersAsync();
    await expect(runPromise).resolves.toBe(false);

    expect(logger.error).toHaveBeenCalledWith('⏱️ Workspace init command timed out: npm install', {
      timeoutMs: 5,
    });

    vi.useRealTimers();
  });

  it('stops after the first failure', async () => {
    vi.mocked(execCommandNoShell).mockRejectedValueOnce(new Error('Command failed'));

    const commands = ['npm install', 'yarn build'];
    await runWorkspaceInitCommands('/workspace/path', commands);

    expect(execCommandNoShell).toHaveBeenCalledTimes(1);
  });

  it('skips commands with shell operators and returns false', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['echo safe && rm -rf /', 'npm install'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(false);

    expect(execCommandNoShell).toHaveBeenCalledTimes(1);
    expect(execCommandNoShell).toHaveBeenCalledWith('npm', ['install'], {
      cwd: '/workspace/path',
      timeoutMs: 10 * 60 * 1000,
    });
    expect(logger.warn).toHaveBeenCalledWith(
      'Skipping workspace init command with shell operators',
      { command: 'echo safe && rm -rf /' }
    );
  });

  it('skips commands with invalid quoting and returns false', async () => {
    vi.mocked(execCommandNoShell).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['echo "unterminated', 'npm install'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(false);

    expect(execCommandNoShell).toHaveBeenCalledTimes(1);
    expect(execCommandNoShell).toHaveBeenCalledWith('npm', ['install'], {
      cwd: '/workspace/path',
      timeoutMs: 10 * 60 * 1000,
    });
    expect(logger.warn).toHaveBeenCalledWith(
      'Skipping workspace init command with invalid quoting',
      { command: 'echo "unterminated' }
    );
  });
});
