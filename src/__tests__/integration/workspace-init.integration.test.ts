/**
 * Integration Tests for workspace init command flows
 * Covers agent workspace creation and snapshot creation
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { TestDatabase, cleanupTestWorkspace, createTestWorkspace } from '../helpers/test-db';
import { createTestProject } from '../helpers/test-fixtures';
import { ProjectRepository } from '../../database/repositories/project.repository';

const execCommandMock = vi.fn().mockResolvedValue({ stdout: '', stderr: '' });
const execCommandNoShellMock = vi.fn().mockResolvedValue({ stdout: '', stderr: '' });

const mockedConfig = {
  snapshotsDir: '',
  workspacePath: '',
  workspacesDir: '',
};

async function seedWorkspace(targetPath: string): Promise<void> {
  await fs.mkdir(targetPath, { recursive: true });
  await fs.writeFile(
    path.join(targetPath, 'package.json'),
    JSON.stringify({ name: 'workspace-init-test' }),
    'utf-8'
  );
  await fs.writeFile(path.join(targetPath, 'README.md'), 'test', 'utf-8');
}

const mockCreateWorktree = vi.fn(
  async (_basePath: string, targetPath: string, _branchName?: string) => {
    await seedWorkspace(targetPath);
  }
);

const mockCreateWorktreeOnRemoteBranch = vi.fn(
  async (
    _basePath: string,
    targetPath: string,
    _remoteBranch: string,
    _localBranchName?: string
  ) => {
    await seedWorkspace(targetPath);
  }
);

vi.mock('../../config/index.js', () => ({
  config: mockedConfig,
}));

vi.mock('../../utils/shell.js', () => ({
  execCommand: (command: string, options?: { cwd?: string; timeoutMs?: number }) =>
    execCommandMock(command, options),
  execCommandNoShell: (
    command: string,
    args: string[],
    options?: { cwd?: string; timeoutMs?: number }
  ) => execCommandNoShellMock(command, args, options),
  escapeShell: (s: string) => s,
}));

vi.mock('../../utils/git-worktree.js', () => ({
  createWorktree: mockCreateWorktree,
  createWorktreeOnRemoteBranch: mockCreateWorktreeOnRemoteBranch,
  removeWorktree: vi.fn().mockResolvedValue(undefined),
  worktreeExists: vi.fn().mockResolvedValue(false),
  generateAgentBranchName: vi.fn().mockReturnValue('agent-branch'),
  generateSnapshotBranchName: vi.fn().mockReturnValue('snapshot-branch'),
  pullWorkspaceRoot: vi.fn().mockResolvedValue(undefined),
}));

describe('Workspace init integration', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let originalHome: string | undefined;

  beforeEach(async () => {
    vi.clearAllMocks();

    testWorkspace = await createTestWorkspace('workspace-init-integration');
    testDb = new TestDatabase(testWorkspace, 'workspace-init-integration');
    const dbManager = await testDb.initialize();

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    const projectRepo = new ProjectRepository(dbManager);
    projectRepo.update(project.id, {
      config: JSON.stringify({
        workspaceInitCommands: ['echo init-one', 'echo init-two'],
      }),
    });

    mockedConfig.snapshotsDir = path.join(testWorkspace, 'snapshots');
    mockedConfig.workspacePath = testWorkspace;
    mockedConfig.workspacesDir = path.join(testWorkspace, 'workspaces');

    await fs.mkdir(mockedConfig.snapshotsDir, { recursive: true });
    await fs.mkdir(mockedConfig.workspacesDir, { recursive: true });

    originalHome = process.env.HOME;
    process.env.HOME = path.join(testWorkspace, 'home');
  });

  afterEach(async () => {
    if (originalHome) {
      process.env.HOME = originalHome;
    } else {
      delete process.env.HOME;
    }

    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  it('runs workspace init commands during agent workspace creation', async () => {
    const mod = await import('../../services/agent-workspace.service.js');
    const service = new mod.AgentWorkspaceService();

    const agentWorkspacePath = await service.createAgentWorkspace(
      testWorkspace,
      'agent-123',
      'developer',
      'task-456'
    );

    const installCallIndex = execCommandMock.mock.calls.findIndex(
      ([command]) => command === 'yarn install --frozen-lockfile'
    );
    const initOneCallIndex = execCommandNoShellMock.mock.calls.findIndex(
      ([command, args]) => command === 'echo' && args?.[0] === 'init-one'
    );
    const initTwoCallIndex = execCommandNoShellMock.mock.calls.findIndex(
      ([command, args]) => command === 'echo' && args?.[0] === 'init-two'
    );

    expect(installCallIndex).toBeGreaterThanOrEqual(0);
    expect(initOneCallIndex).toBeGreaterThan(installCallIndex);
    expect(initTwoCallIndex).toBeGreaterThan(initOneCallIndex);

    const initOneCall = execCommandNoShellMock.mock.calls[initOneCallIndex];
    const initTwoCall = execCommandNoShellMock.mock.calls[initTwoCallIndex];

    expect(initOneCall[2]).toEqual({ cwd: agentWorkspacePath, timeoutMs: 10 * 60 * 1000 });
    expect(initTwoCall[2]).toEqual({ cwd: agentWorkspacePath, timeoutMs: 10 * 60 * 1000 });
  });

  it('runs workspace init commands during snapshot creation', async () => {
    const mod = await import('../../services/workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const snapshotPath = await service.createSnapshot('org/repo', 118, 'session-1');

    const initCall = execCommandNoShellMock.mock.calls.find(
      ([command, args]) => command === 'echo' && args?.[0] === 'init-one'
    );

    expect(initCall).toBeDefined();
    expect(initCall?.[2]).toEqual({ cwd: snapshotPath, timeoutMs: 10 * 60 * 1000 });
  });

  it('runs workspace init commands during temp snapshot creation', async () => {
    const mod = await import('../../services/workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const snapshotPath = await service.createTempSnapshot('org/repo', 118);

    const initCall = execCommandNoShellMock.mock.calls.find(
      ([command, args]) => command === 'echo' && args?.[0] === 'init-one'
    );

    expect(initCall).toBeDefined();
    expect(initCall?.[2]).toEqual({ cwd: snapshotPath, timeoutMs: 10 * 60 * 1000 });
  });

  it('runs workspace init commands during PR snapshot creation', async () => {
    const mod = await import('../../services/workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const snapshotPath = await service.createPRSnapshot(
      'org/repo',
      118,
      'feature-branch',
      'origin',
      testWorkspace
    );

    const initCall = execCommandNoShellMock.mock.calls.find(
      ([command, args]) => command === 'echo' && args?.[0] === 'init-one'
    );

    expect(initCall).toBeDefined();
    expect(initCall?.[2]).toEqual({ cwd: snapshotPath, timeoutMs: 10 * 60 * 1000 });
  });

  it('continues agent workspace creation when init command fails', async () => {
    execCommandNoShellMock.mockRejectedValueOnce(new Error('Command failed'));

    const mod = await import('../../services/agent-workspace.service.js');
    const service = new mod.AgentWorkspaceService();

    const agentWorkspacePath = await service.createAgentWorkspace(
      testWorkspace,
      'agent-123',
      'developer',
      'task-456'
    );

    const files = await fs.readdir(agentWorkspacePath);
    expect(files.length).toBeGreaterThan(0);
    expect(execCommandNoShellMock).toHaveBeenCalledTimes(1);
  });

  it('continues snapshot creation when init command times out', async () => {
    execCommandNoShellMock.mockRejectedValueOnce(
      new Error('Workspace init command 1/2 timed out after 5ms')
    );

    const mod = await import('../../services/workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const snapshotPath = await service.createSnapshot('org/repo', 118, 'session-timeout');

    const files = await fs.readdir(snapshotPath);
    expect(files.length).toBeGreaterThan(0);
    expect(execCommandNoShellMock).toHaveBeenCalledTimes(1);
  });

  it('does not rerun init commands during snapshot rename', async () => {
    const mod = await import('../../services/workspace-snapshot.js');
    const service = new mod.WorkspaceSnapshotService();

    const snapshotPath = await service.createTempSnapshot('org/repo', 118);
    execCommandNoShellMock.mockClear();

    await service.renameSnapshot(snapshotPath, 'org/repo', 118, 'session-2');

    expect(execCommandNoShellMock).not.toHaveBeenCalled();
  });
});
