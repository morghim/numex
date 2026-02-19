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
import { execCommand } from '../shell.js';
import { logger } from '../logger.js';

vi.mock('../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

vi.mock('../shell.js', () => ({
  execCommand: vi.fn(),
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

  it('returns empty array when key is missing or not an array', () => {
    expect(parseWorkspaceInitCommandsFromObject({})).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject({ otherKey: 'value' })).toEqual([]);
    expect(parseWorkspaceInitCommandsFromObject({ workspaceInitCommands: 'nope' })).toEqual([]);
  });

  it('filters non-strings and trims whitespace', () => {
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
    vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['npm install', 'yarn build'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(true);

    const timeoutMs = 10 * 60 * 1000;

    expect(execCommand).toHaveBeenNthCalledWith(1, 'npm install', { cwd: '/workspace/path', timeoutMs });
    expect(execCommand).toHaveBeenNthCalledWith(2, 'yarn build', { cwd: '/workspace/path', timeoutMs });
    expect(logger.info).toHaveBeenCalledWith('Running 2 workspace init commands', { commands, timeoutMs });
  });

  it('skips empty or whitespace commands before running', async () => {
    vi.mocked(execCommand).mockResolvedValue({ stdout: '', stderr: '' });

    const commands = ['  ', '', 'npm install', '  yarn build  ', '\n'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(true);

    const timeoutMs = 10 * 60 * 1000;
    expect(execCommand).toHaveBeenNthCalledWith(1, 'npm install', { cwd: '/workspace/path', timeoutMs });
    expect(execCommand).toHaveBeenNthCalledWith(2, 'yarn build', { cwd: '/workspace/path', timeoutMs });
    expect(execCommand).toHaveBeenCalledTimes(2);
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
    vi.mocked(execCommand)
      .mockResolvedValueOnce({ stdout: '', stderr: '' })
      .mockRejectedValueOnce(new Error('Command failed'));

    const commands = ['npm install', 'yarn build'];
    await expect(runWorkspaceInitCommands('/workspace/path', commands)).resolves.toBe(false);

    expect(execCommand).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith(
      '❌ Workspace init command failed: yarn build',
      { error: 'Command failed' }
    );
  });

  it('stops after the first failure', async () => {
    vi.mocked(execCommand).mockRejectedValueOnce(new Error('Command failed'));

    const commands = ['npm install', 'yarn build'];
    await runWorkspaceInitCommands('/workspace/path', commands);

    expect(execCommand).toHaveBeenCalledTimes(1);
  });
});
