/**
 * Integration Tests — Agent Runtime Router wired to real service methods
 *
 * These tests verify the full call chain through mocked service instances:
 *   AgentRuntimeRouter → CursorAgentService | OpencodeAgentService
 *
 * Approach: mock both backing services, import the real router, then confirm
 * the router delegates to the correct service and passes options through
 * unchanged. This catches regressions in the wiring without needing a real
 * binary or spawned process.
 *
 * Separate describe blocks cover:
 *   1. Stage → service delegation (auto defaults)
 *   2. AGENT_RUNTIME global override
 *   3. Per-stage env var override
 *   4. Option passthrough (model, resumeSessionId, taskId, timeout)
 *   5. Return value shapes (string vs AgentResponse)
 *   6. Error propagation from service back through router
 *   7. resolveRuntime() is consistent with actual delegation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ── Hoist mocks so they apply before module imports ───────────────────────────

vi.mock('../cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: vi.fn(),
    spawnAgent: vi.fn(),
    verifyAgent: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../opencode-agent.service.js', () => ({
  opencodeAgentService: {
    spawnAgentAndCollectResponse: vi.fn(),
    verifyAgent: vi.fn().mockResolvedValue(undefined),
  },
}));

// Import mocked service instances
import { cursorAgentService } from '../cursor-agent.service.js';
import { opencodeAgentService } from '../opencode-agent.service.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

const cursorMock = vi.mocked(cursorAgentService.spawnAgentAndCollectResponse);
const opencodeMock = vi.mocked(opencodeAgentService.spawnAgentAndCollectResponse);

function resetEnv() {
  delete process.env.AGENT_RUNTIME;
  delete process.env.AGENT_RUNTIME_TRIAGE;
  delete process.env.AGENT_RUNTIME_PLANNING;
  delete process.env.AGENT_RUNTIME_CODING;
  delete process.env.AGENT_RUNTIME_REVIEW;
  delete process.env.AGENT_RUNTIME_PLAN_VALIDATION;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Agent Runtime Router — integration wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetEnv();
    cursorMock.mockResolvedValue('cursor response');
    opencodeMock.mockResolvedValue('opencode response');
  });

  afterEach(() => {
    resetEnv();
    vi.resetModules();
  });

  // ── 1. Stage → service delegation ─────────────────────────────────────────

  describe('1. Stage → service delegation (AGENT_RUNTIME=auto)', () => {
    async function getRouter() {
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      return agentRuntimeRouter;
    }

    it('coding stage delegates to opencode', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'coding' });
      expect(opencodeMock).toHaveBeenCalledOnce();
      expect(cursorMock).not.toHaveBeenCalled();
    });

    it('triage stage delegates to opencode', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'triage' });
      expect(opencodeMock).toHaveBeenCalledOnce();
      expect(cursorMock).not.toHaveBeenCalled();
    });

    it('planning stage delegates to opencode', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'planning' });
      expect(opencodeMock).toHaveBeenCalledOnce();
      expect(cursorMock).not.toHaveBeenCalled();
    });

    it('review stage delegates to cursor', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'review' });
      expect(cursorMock).toHaveBeenCalledOnce();
      expect(opencodeMock).not.toHaveBeenCalled();
    });

    it('planValidation stage delegates to cursor', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'planValidation' });
      expect(cursorMock).toHaveBeenCalledOnce();
      expect(opencodeMock).not.toHaveBeenCalled();
    });

    it('undefined stage defaults to opencode', async () => {
      process.env.AGENT_RUNTIME = 'auto';
      const router = await getRouter();
      await router.spawnAgentAndCollectResponse('prompt', '/ws');
      expect(opencodeMock).toHaveBeenCalledOnce();
    });
  });

  // ── 2. AGENT_RUNTIME global override ──────────────────────────────────────

  describe('2. AGENT_RUNTIME=cursor forces cursor for all stages', () => {
    it.each(['triage', 'planning', 'coding', 'review', 'planValidation'] as const)(
      '%s stage uses cursor when AGENT_RUNTIME=cursor',
      async (stage) => {
        vi.resetModules();
        process.env.AGENT_RUNTIME = 'cursor';
        const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
        await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage });
        expect(cursorMock).toHaveBeenCalledOnce();
        expect(opencodeMock).not.toHaveBeenCalled();
        vi.clearAllMocks();
      }
    );
  });

  describe('3. AGENT_RUNTIME=opencode forces opencode for all stages', () => {
    it.each(['triage', 'planning', 'coding', 'review', 'planValidation'] as const)(
      '%s stage uses opencode when AGENT_RUNTIME=opencode',
      async (stage) => {
        vi.resetModules();
        process.env.AGENT_RUNTIME = 'opencode';
        const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
        await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage });
        expect(opencodeMock).toHaveBeenCalledOnce();
        expect(cursorMock).not.toHaveBeenCalled();
        vi.clearAllMocks();
      }
    );
  });

  // ── 3. Per-stage env override ──────────────────────────────────────────────

  describe('4. Per-stage env var overrides', () => {
    it('AGENT_RUNTIME_CODING=cursor overrides auto for coding only', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'auto';
      process.env.AGENT_RUNTIME_CODING = 'cursor';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');

      // coding → cursor (overridden)
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'coding' });
      expect(cursorMock).toHaveBeenCalledTimes(1);
      expect(opencodeMock).not.toHaveBeenCalled();

      vi.clearAllMocks();

      // planning → still opencode (not overridden)
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'planning' });
      expect(opencodeMock).toHaveBeenCalledTimes(1);
      expect(cursorMock).not.toHaveBeenCalled();
    });

    it('AGENT_RUNTIME_REVIEW=opencode overrides auto for review', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'auto';
      process.env.AGENT_RUNTIME_REVIEW = 'opencode';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');

      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'review' });
      expect(opencodeMock).toHaveBeenCalledOnce();
      expect(cursorMock).not.toHaveBeenCalled();
    });
  });

  // ── 4. Option passthrough ──────────────────────────────────────────────────

  describe('5. Option passthrough', () => {
    it('passes model to opencode service', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', {
        stage: 'coding',
        model: 'local/Qwen3-Coder-Next',
      });
      expect(opencodeMock).toHaveBeenCalledWith('p', '/ws', expect.objectContaining({
        model: 'local/Qwen3-Coder-Next',
      }));
    });

    it('passes resumeSessionId to cursor service', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'cursor';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', {
        stage: 'review',
        resumeSessionId: 'sess-abc',
      });
      expect(cursorMock).toHaveBeenCalledWith('p', '/ws', expect.objectContaining({
        resumeSessionId: 'sess-abc',
      }));
    });

    it('passes taskId through to service', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', {
        stage: 'coding',
        taskId: 'task-999',
      });
      expect(opencodeMock).toHaveBeenCalledWith('p', '/ws', expect.objectContaining({
        taskId: 'task-999',
      }));
    });

    it('passes timeout through to service', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', {
        stage: 'coding',
        timeout: 300000,
      });
      expect(opencodeMock).toHaveBeenCalledWith('p', '/ws', expect.objectContaining({
        timeout: 300000,
      }));
    });

    it('does NOT pass stage field to backing service', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'coding' });
      const callArgs = opencodeMock.mock.calls[0][2] as Record<string, unknown>;
      expect(callArgs).not.toHaveProperty('stage');
    });
  });

  // ── 5. Return value shapes ─────────────────────────────────────────────────

  describe('6. Return value shapes', () => {
    it('returns plain string when service returns string', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      opencodeMock.mockResolvedValue('plain text');
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      const result = await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'coding' });
      expect(result).toBe('plain text');
    });

    it('returns AgentResponse object when service returns one', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      opencodeMock.mockResolvedValue({ text: 'done', sessionId: 'sess-1', totalToolCalls: 3 } as any);
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      const result = await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'coding' });
      expect(result).toMatchObject({ text: 'done', sessionId: 'sess-1', totalToolCalls: 3 });
    });

    it('returns cursor string response for review', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'cursor';
      cursorMock.mockResolvedValue('cursor review text');
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      const result = await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'review' });
      expect(result).toBe('cursor review text');
    });
  });

  // ── 6. Error propagation ───────────────────────────────────────────────────

  describe('7. Error propagation', () => {
    it('propagates opencode service error', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'opencode';
      opencodeMock.mockRejectedValue(new Error('model overloaded'));
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await expect(
        agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'coding' })
      ).rejects.toThrow('model overloaded');
    });

    it('propagates cursor service error', async () => {
      vi.resetModules();
      process.env.AGENT_RUNTIME = 'cursor';
      cursorMock.mockRejectedValue(new Error('agent timeout'));
      const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');
      await expect(
        agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage: 'review' })
      ).rejects.toThrow('agent timeout');
    });
  });

  // ── 7. resolveRuntime consistency ─────────────────────────────────────────

  describe('8. resolveRuntime() matches actual delegation', () => {
    it('resolveRuntime result matches which service was actually called', async () => {
      const stages = ['triage', 'planning', 'coding', 'review', 'planValidation'] as const;

      for (const stage of stages) {
        vi.resetModules();
        process.env.AGENT_RUNTIME = 'auto';
        const { agentRuntimeRouter } = await import('../agent-runtime-router.service.js');

        const runtime = agentRuntimeRouter.resolveRuntime(stage);
        vi.clearAllMocks();
        await agentRuntimeRouter.spawnAgentAndCollectResponse('p', '/ws', { stage });

        if (runtime === 'opencode') {
          expect(opencodeMock, `stage=${stage} should call opencode`).toHaveBeenCalledOnce();
          expect(cursorMock, `stage=${stage} should NOT call cursor`).not.toHaveBeenCalled();
        } else {
          expect(cursorMock, `stage=${stage} should call cursor`).toHaveBeenCalledOnce();
          expect(opencodeMock, `stage=${stage} should NOT call opencode`).not.toHaveBeenCalled();
        }

        vi.clearAllMocks();
      }
    });
  });
});
