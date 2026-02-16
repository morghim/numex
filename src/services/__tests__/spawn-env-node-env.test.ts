/**
 * Unit tests: spawn is called with env.NODE_ENV === 'development'; when customEnv.NODE_ENV is set, that value is used.
 * Also covers dependency install (execCommand) where relevant.
 * Issue #96: Set NODE_ENV=development when spawning agent so npm install includes devDependencies.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockSpawn = vi.fn();
const mockFsAccess = vi.fn();

vi.mock('child_process', () => ({
  spawn: (...args: unknown[]) => mockSpawn(...args),
}));

vi.mock('fs', () => ({
  promises: {
    access: (...args: unknown[]) => mockFsAccess(...args),
  },
}));

vi.mock('../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('../../config/index.js', () => ({
  config: { agentCmd: '/usr/bin/agent', model: 'auto' },
}));

describe('NODE_ENV and customEnv in spawn', () => {
  const fakeChild = {
    stdout: { on: vi.fn() },
    stderr: { on: vi.fn() },
    on: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFsAccess.mockResolvedValue(undefined);
    mockSpawn.mockReturnValue(fakeChild);
  });

  describe('CursorAgentService', () => {
    it('passes NODE_ENV=development to spawn when no customEnv', async () => {
      const { CursorAgentService } = await import('../cursor-agent.service.js');
      const service = new CursorAgentService('/usr/bin/agent');
      await service.spawnAgent('hi', '/tmp/ws');
      expect(mockSpawn).toHaveBeenCalled();
      const opts = mockSpawn.mock.calls[0]?.[2] as { env?: NodeJS.ProcessEnv };
      expect(opts?.env?.NODE_ENV).toBe('development');
    });

    it('allows customEnv to override NODE_ENV', async () => {
      const { CursorAgentService } = await import('../cursor-agent.service.js');
      const service = new CursorAgentService('/usr/bin/agent');
      await service.spawnAgent('hi', '/tmp/ws', {
        customEnv: { NODE_ENV: 'production', GITHUB_TOKEN: 'secret' },
      });
      expect(mockSpawn).toHaveBeenCalled();
      const opts = mockSpawn.mock.calls[0]?.[2] as { env?: NodeJS.ProcessEnv };
      expect(opts?.env?.NODE_ENV).toBe('production');
      expect(opts?.env?.GITHUB_TOKEN).toBe('secret');
    });
  });

  describe('AgentProcessService', () => {
    it('passes NODE_ENV=development to spawn when no customEnv', async () => {
      const { AgentProcessService } = await import('../agent-process.service.js');
      const service = new AgentProcessService('/usr/bin/agent');
      await service.spawnAgent('hi', '/tmp/ws');
      expect(mockSpawn).toHaveBeenCalled();
      const opts = mockSpawn.mock.calls[0]?.[2] as { env?: NodeJS.ProcessEnv };
      expect(opts?.env?.NODE_ENV).toBe('development');
    });

    it('allows customEnv to override NODE_ENV', async () => {
      const { AgentProcessService } = await import('../agent-process.service.js');
      const service = new AgentProcessService('/usr/bin/agent');
      await service.spawnAgent('hi', '/tmp/ws', {
        customEnv: { NODE_ENV: 'production' },
      });
      expect(mockSpawn).toHaveBeenCalled();
      const opts = mockSpawn.mock.calls[0]?.[2] as { env?: NodeJS.ProcessEnv };
      expect(opts?.env?.NODE_ENV).toBe('production');
    });
  });
});
