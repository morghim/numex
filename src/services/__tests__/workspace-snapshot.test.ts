/**
 * Unit tests for WorkspaceSnapshotService
 * Smoke tests and MCP-related behavior (mocked fs)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockMkdir = vi.fn();
const mockReaddir = vi.fn();
const mockReadFile = vi.fn();
const mockWriteFile = vi.fn();
const mockAccess = vi.fn();

vi.mock('fs', async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import('fs');
  return {
    ...actual,
    promises: {
      ...actual.promises,
      mkdir: (...args: unknown[]) => mockMkdir(...args),
      readdir: (...args: unknown[]) => mockReaddir(...args),
      readFile: (...args: unknown[]) => mockReadFile(...args),
      writeFile: (...args: unknown[]) => mockWriteFile(...args),
      access: (...args: unknown[]) => mockAccess(...args),
    },
  };
});

vi.mock('../../utils/paths.js', () => ({
  getSnapshotPath: (dir: string, repo: string, issue: number, id: string) =>
    `${dir}/${repo.replace('/', '-')}-${issue}-${id}`,
}));

vi.mock('../../utils/git-worktree.js', () => ({
  createWorktree: vi.fn().mockResolvedValue(undefined),
  createWorktreeOnRemoteBranch: vi.fn().mockResolvedValue(undefined),
  removeWorktree: vi.fn().mockResolvedValue(undefined),
  worktreeExists: vi.fn().mockResolvedValue(false),
  generateSnapshotBranchName: vi.fn().mockReturnValue('snapshot-branch'),
  pullWorkspaceRoot: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../utils/shell.js', () => ({
  execCommand: vi.fn().mockResolvedValue(undefined),
  escapeShell: (s: string) => s,
}));

const mockGetWorkspaceInitCommands = vi.fn();
const mockRunWorkspaceInitCommands = vi.fn();

vi.mock('../../utils/workspace-init.js', () => ({
  getWorkspaceInitCommands: (...args: unknown[]) => mockGetWorkspaceInitCommands(...args),
  runWorkspaceInitCommands: (...args: unknown[]) => mockRunWorkspaceInitCommands(...args),
}));

vi.mock('../../config/index.js', () => ({
  config: {
    snapshotsDir: '/tmp/snapshots',
    workspacePath: '/workspace',
  },
}));

vi.mock('../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

describe('WorkspaceSnapshotService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMkdir.mockResolvedValue(undefined);
    mockReaddir.mockResolvedValue(['package.json', 'src']);
    mockAccess.mockRejectedValue(new Error('not exists')); // so we write new files
    mockReadFile.mockImplementation((path: string) => {
      if (String(path).endsWith('mcp.json')) {
        return Promise.resolve(
          JSON.stringify({ mcpServers: { github: {}, todo: {} } })
        );
      }
      return Promise.reject(new Error('unknown file'));
    });
    mockWriteFile.mockResolvedValue(undefined);
    mockGetWorkspaceInitCommands.mockResolvedValue([]);
    mockRunWorkspaceInitCommands.mockResolvedValue(true);
  });

  it('exports WorkspaceSnapshotService and workspaceSnapshot instance', async () => {
    const mod = await import('../workspace-snapshot.js');
    expect(mod.WorkspaceSnapshotService).toBeDefined();
    expect(mod.workspaceSnapshot).toBeDefined();
    expect(mod.workspaceSnapshot).toBeInstanceOf(mod.WorkspaceSnapshotService);
  });

  it('has createTempSnapshot and createSnapshot methods', async () => {
    const mod = await import('../workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();
    expect(typeof service.createTempSnapshot).toBe('function');
    expect(typeof service.createSnapshot).toBe('function');
  });

  it('runs workspace init commands during snapshot creation', async () => {
    const mod = await import('../workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    mockGetWorkspaceInitCommands.mockResolvedValue(['npm rebuild better-sqlite3']);

    await service.createSnapshot('org/repo', 118, 'session-1');

    expect(mockGetWorkspaceInitCommands).toHaveBeenCalled();
    expect(mockRunWorkspaceInitCommands).toHaveBeenCalledWith(
      '/tmp/snapshots/org-repo-118-session-1',
      ['npm rebuild better-sqlite3']
    );
  });

  it('runs workspace init commands during temp snapshot creation', async () => {
    const mod = await import('../workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(1234567890);
    mockGetWorkspaceInitCommands.mockResolvedValue(['npm rebuild better-sqlite3']);

    await service.createTempSnapshot('org/repo', 118);

    dateNowSpy.mockRestore();

    expect(mockRunWorkspaceInitCommands).toHaveBeenCalledWith(
      '/tmp/snapshots/org-repo-118-temp_1234567890',
      ['npm rebuild better-sqlite3']
    );
  });

  it('runs workspace init commands during PR snapshot creation', async () => {
    const mod = await import('../workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(1234567890);
    mockGetWorkspaceInitCommands.mockResolvedValue(['npm rebuild better-sqlite3']);

    await service.createPRSnapshot('org/repo', 118, 'feature-branch');

    dateNowSpy.mockRestore();

    expect(mockRunWorkspaceInitCommands).toHaveBeenCalledWith(
      '/tmp/snapshots/org-repo-118-temp_1234567890',
      ['npm rebuild better-sqlite3']
    );
  });
});
