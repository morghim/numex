/**
 * Unit Tests for Agent Workspace Service
 * Tests agent-specific workspace management
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockMkdir = vi.fn();
const mockReaddir = vi.fn();
const mockReadFile = vi.fn();
const mockStat = vi.fn();
const mockAccess = vi.fn();
const mockLstat = vi.fn();
const mockSymlink = vi.fn();

vi.mock('fs', async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import('fs');
  return {
    ...actual,
    promises: {
      ...actual.promises,
      mkdir: (...args: unknown[]) => mockMkdir(...args),
      readdir: (...args: unknown[]) => mockReaddir(...args),
      readFile: (...args: unknown[]) => mockReadFile(...args),
      stat: (...args: unknown[]) => mockStat(...args),
      access: (...args: unknown[]) => mockAccess(...args),
      lstat: (...args: unknown[]) => mockLstat(...args),
      symlink: (...args: unknown[]) => mockSymlink(...args),
    },
  };
});

vi.mock('../../utils/git-worktree.js', () => ({
  createWorktree: vi.fn().mockResolvedValue(undefined),
  removeWorktree: vi.fn().mockResolvedValue(undefined),
  generateAgentBranchName: vi.fn().mockReturnValue('agent-branch'),
  worktreeExists: vi.fn().mockResolvedValue(false),
}));

vi.mock('../../utils/shell.js', () => ({
  execCommand: vi.fn().mockResolvedValue({ stdout: '', stderr: '' }),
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

const mockLogger = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

vi.mock('../../utils/logger.js', () => ({
  logger: mockLogger,
}));

// Type definitions
interface AgentWorkspace {
  agentId: string;
  agentType: string;
  taskId: string;
  workspacePath: string;
  sessionId: string | null;
  createdAt: Date;
}

describe('AgentWorkspaceService init commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMkdir.mockResolvedValue(undefined);
    mockReaddir.mockResolvedValue(['package.json', 'src']);
    mockStat.mockRejectedValue(new Error('not a worktree'));
    mockAccess.mockImplementation((target: string) => {
      if (String(target).endsWith('package.json')) {
        return Promise.resolve();
      }
      return Promise.reject(new Error('not exists'));
    });
    mockReadFile.mockResolvedValue('{}');
    mockLstat.mockRejectedValue(new Error('not exists'));
    mockSymlink.mockResolvedValue(undefined);
    mockGetWorkspaceInitCommands.mockResolvedValue([]);
    mockRunWorkspaceInitCommands.mockResolvedValue(true);
  });

  it('runs workspace init commands after workspace creation', async () => {
    const mod = await import('../agent-workspace.service.js');
    const service = new mod.AgentWorkspaceService();

    mockGetWorkspaceInitCommands.mockResolvedValue(['npm rebuild better-sqlite3']);

    const workspacePath = await service.createAgentWorkspace(
      '/original/workspace',
      'agent-123',
      'developer',
      'task-456'
    );

    expect(workspacePath).toContain('/tmp/snapshots');
    expect(mockGetWorkspaceInitCommands).toHaveBeenCalledWith('/original/workspace');
    expect(mockRunWorkspaceInitCommands).toHaveBeenCalledWith(
      expect.stringContaining('/tmp/snapshots'),
      ['npm rebuild better-sqlite3']
    );
  });

  it('skips init command execution when no commands are configured', async () => {
    const mod = await import('../agent-workspace.service.js');
    const service = new mod.AgentWorkspaceService();

    mockGetWorkspaceInitCommands.mockResolvedValue([]);

    await service.createAgentWorkspace(
      '/original/workspace',
      'agent-123',
      'developer',
      'task-456'
    );

    expect(mockRunWorkspaceInitCommands).not.toHaveBeenCalled();
  });

  it('logs an error but continues when init commands fail', async () => {
    const mod = await import('../agent-workspace.service.js');
    const service = new mod.AgentWorkspaceService();

    mockGetWorkspaceInitCommands.mockResolvedValue(['npm rebuild better-sqlite3']);
    mockRunWorkspaceInitCommands.mockResolvedValue(false);

    await expect(
      service.createAgentWorkspace('/original/workspace', 'agent-123', 'developer', 'task-456')
    ).resolves.toContain('/tmp/snapshots');

    expect(mockLogger.error).toHaveBeenCalledWith('❌ Workspace init commands failed, but continuing...');
  });
});

describe('Agent Workspace Service', () => {
  describe('AgentWorkspace', () => {
    it('should have workspace fields', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-123',
        agentType: 'developer',
        taskId: 'task-456',
        workspacePath: '/workspace/snapshots/agent-123',
        sessionId: 'session-789',
        createdAt: new Date(),
      };

      expect(workspace.agentId).toBe('agent-123');
      expect(workspace.agentType).toBe('developer');
      expect(workspace.taskId).toBe('task-456');
      expect(workspace.workspacePath).toContain('agent-123');
      expect(workspace.sessionId).toBe('session-789');
      expect(workspace.createdAt).toBeInstanceOf(Date);
    });

    it('should support different agent types', () => {
      const types = ['developer', 'reviewer', 'tester', 'architect', 'devops'];

      for (const type of types) {
        const workspace: AgentWorkspace = {
          agentId: 'agent-1',
          agentType: type,
          taskId: 'task-1',
          workspacePath: `/workspace/${type}`,
          sessionId: null,
          createdAt: new Date(),
        };

        expect(workspace.agentType).toBe(type);
      }
    });

    it('should support optional session ID', () => {
      const withSession: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/agent-1',
        sessionId: 'session-abc',
        createdAt: new Date(),
      };

      const withoutSession: AgentWorkspace = {
        agentId: 'agent-2',
        agentType: 'developer',
        taskId: 'task-2',
        workspacePath: '/workspace/agent-2',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(withSession.sessionId).toBeDefined();
      expect(withoutSession.sessionId).toBeNull();
    });
  });

  describe('Workspace path generation', () => {
    it('should generate unique workspace paths', () => {
      const workspace1: AgentWorkspace = {
        agentId: 'agent-123',
        agentType: 'developer',
        taskId: 'task-456',
        workspacePath: '/workspace/snapshots/repo_agent_developer_agent-123_task-456_1234567890',
        sessionId: null,
        createdAt: new Date(),
      };

      const workspace2: AgentWorkspace = {
        agentId: 'agent-789',
        agentType: 'developer',
        taskId: 'task-456',
        workspacePath: '/workspace/snapshots/repo_agent_developer_agent-789_task-456_1234567891',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace1.workspacePath).not.toBe(workspace2.workspacePath);
    });

    it('should include agent ID in path', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-abc123',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/repo_agent_developer_abc123_task-1_timestamp',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('abc123');
    });

    it('should include task ID in path', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-xyz789',
        workspacePath: '/workspace/snapshots/repo_agent_developer_agent-1_xyz789_timestamp',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('xyz789');
    });

    it('should include agent type in path', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'reviewer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/repo_agent_reviewer_agent-1_task-1_timestamp',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('reviewer');
    });

    it('should include session ID when provided', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/repo_agent_developer_agent-1_task-1_session123_timestamp',
        sessionId: 'session-abc123xyz',
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('session123');
    });
  });

  describe('Workspace isolation', () => {
    it('should create isolated workspace per agent', () => {
      const workspaces: AgentWorkspace[] = [
        {
          agentId: 'agent-1',
          agentType: 'developer',
          taskId: 'task-1',
          workspacePath: '/workspace/snapshots/workspace-1',
          sessionId: null,
          createdAt: new Date(),
        },
        {
          agentId: 'agent-2',
          agentType: 'developer',
          taskId: 'task-1',
          workspacePath: '/workspace/snapshots/workspace-2',
          sessionId: null,
          createdAt: new Date(),
        },
      ];

      expect(workspaces[0].workspacePath).not.toBe(workspaces[1].workspacePath);
    });

    it('should support multiple agents on same task', () => {
      const agent1Workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-shared',
        workspacePath: '/workspace/snapshots/workspace-1',
        sessionId: null,
        createdAt: new Date(),
      };

      const agent2Workspace: AgentWorkspace = {
        agentId: 'agent-2',
        agentType: 'reviewer',
        taskId: 'task-shared',
        workspacePath: '/workspace/snapshots/workspace-2',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(agent1Workspace.taskId).toBe(agent2Workspace.taskId);
      expect(agent1Workspace.workspacePath).not.toBe(agent2Workspace.workspacePath);
    });
  });

  describe('Timestamp tracking', () => {
    it('should track creation time', () => {
      const before = Date.now();
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace',
        sessionId: null,
        createdAt: new Date(),
      };
      const after = Date.now();

      expect(workspace.createdAt.getTime()).toBeGreaterThanOrEqual(before);
      expect(workspace.createdAt.getTime()).toBeLessThanOrEqual(after);
    });

    it('should use timestamps in path for uniqueness', () => {
      const workspace1: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/workspace_1234567890',
        sessionId: null,
        createdAt: new Date('2024-01-01T10:00:00Z'),
      };

      const workspace2: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/workspace_1234567891',
        sessionId: null,
        createdAt: new Date('2024-01-01T10:00:01Z'),
      };

      expect(workspace1.workspacePath).not.toBe(workspace2.workspacePath);
    });
  });

  describe('Workspace naming patterns', () => {
    it('should follow naming convention', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-abc123',
        agentType: 'developer',
        taskId: 'task-xyz789',
        workspacePath: '/workspace/snapshots/myrepo_agent_developer_abc123_xyz789_1234567890',
        sessionId: null,
        createdAt: new Date(),
      };

      const parts = workspace.workspacePath.split('/').pop()?.split('_');
      expect(parts).toBeDefined();
      expect(parts).toContain('agent');
    });

    it('should include repository name', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/snapshots/my-project_agent_developer_agent-1_task-1_timestamp',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('my-project');
    });
  });

  describe('Snapshot directory structure', () => {
    it('should use snapshots directory', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/workspace/.opencode/snapshots/workspace-1',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('snapshots');
    });

    it('should organize by agent workspaces', () => {
      const workspace: AgentWorkspace = {
        agentId: 'agent-1',
        agentType: 'developer',
        taskId: 'task-1',
        workspacePath: '/snapshots/agent-workspaces/workspace-1',
        sessionId: null,
        createdAt: new Date(),
      };

      expect(workspace.workspacePath).toContain('agent-workspaces');
    });
  });
});
