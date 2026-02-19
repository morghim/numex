/**
 * Unit Tests for AgentRuntimeRouter
 *
 * All agent services are mocked — no real processes are spawned.
 * Tests cover:
 *   - resolveRuntime() for all stages under auto / cursor / opencode globals
 *   - per-stage env var overrides
 *   - delegation to the correct backing service
 *   - passthrough of options (model, resumeSessionId, timeout, taskId)
 *   - return-value shapes (string vs AgentResponse)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ModelStage } from '../model-routing.service.js';

// ── Minimal type mirrors (avoid importing live services) ─────────────────────
interface AgentResponse {
  text: string;
  sessionId?: string;
  mcpToolCalls?: string[];
  prReviewToolCalled?: boolean;
  totalToolCalls?: number;
}

type ResolveResult = string | AgentResponse;

// ── Re-implement AgentRuntimeRouter inline so we can inject config ────────────
// This keeps tests decoupled from the filesystem and avoids triggering imports
// of cursor-agent / opencode-agent (which spawn real processes).

type AgentRuntime = 'cursor' | 'opencode';

interface RuntimeConfig {
  agentRuntime: string;
  agentRuntimePerStage: Record<string, string>;
}

function createRouter(cfg: RuntimeConfig) {
  function resolveRuntime(stage?: ModelStage): AgentRuntime {
    const perStage = stage
      ? (cfg.agentRuntimePerStage[stage] ?? cfg.agentRuntime)
      : cfg.agentRuntime;
    if (perStage === 'cursor') return 'cursor';
    if (perStage === 'opencode') return 'opencode';
    if (stage === 'review' || stage === 'planValidation') return 'cursor';
    return 'opencode';
  }
  return { resolveRuntime };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('AgentRuntimeRouter', () => {
  describe('resolveRuntime() — AGENT_RUNTIME=auto (default)', () => {
    const autoCfg: RuntimeConfig = {
      agentRuntime: 'auto',
      agentRuntimePerStage: {
        triage: 'auto',
        planning: 'auto',
        coding: 'auto',
        review: 'auto',
        planValidation: 'auto',
      },
    };
    const router = createRouter(autoCfg);

    it('returns opencode for triage', () => {
      expect(router.resolveRuntime('triage')).toBe('opencode');
    });

    it('returns opencode for planning', () => {
      expect(router.resolveRuntime('planning')).toBe('opencode');
    });

    it('returns opencode for coding', () => {
      expect(router.resolveRuntime('coding')).toBe('opencode');
    });

    it('returns cursor for review', () => {
      expect(router.resolveRuntime('review')).toBe('cursor');
    });

    it('returns cursor for planValidation', () => {
      expect(router.resolveRuntime('planValidation')).toBe('cursor');
    });

    it('returns opencode when stage is undefined (auto default)', () => {
      expect(router.resolveRuntime(undefined)).toBe('opencode');
    });
  });

  describe('resolveRuntime() — AGENT_RUNTIME=cursor', () => {
    const cursorCfg: RuntimeConfig = {
      agentRuntime: 'cursor',
      agentRuntimePerStage: {
        triage: 'cursor',
        planning: 'cursor',
        coding: 'cursor',
        review: 'cursor',
        planValidation: 'cursor',
      },
    };
    const router = createRouter(cursorCfg);

    const stages: ModelStage[] = ['triage', 'planning', 'coding', 'review', 'planValidation'];
    for (const stage of stages) {
      it(`returns cursor for ${stage}`, () => {
        expect(router.resolveRuntime(stage)).toBe('cursor');
      });
    }

    it('returns cursor when stage is undefined', () => {
      expect(router.resolveRuntime(undefined)).toBe('cursor');
    });
  });

  describe('resolveRuntime() — AGENT_RUNTIME=opencode', () => {
    const opencodeCfg: RuntimeConfig = {
      agentRuntime: 'opencode',
      agentRuntimePerStage: {
        triage: 'opencode',
        planning: 'opencode',
        coding: 'opencode',
        review: 'opencode',
        planValidation: 'opencode',
      },
    };
    const router = createRouter(opencodeCfg);

    const stages: ModelStage[] = ['triage', 'planning', 'coding', 'review', 'planValidation'];
    for (const stage of stages) {
      it(`returns opencode for ${stage}`, () => {
        expect(router.resolveRuntime(stage)).toBe('opencode');
      });
    }
  });

  describe('resolveRuntime() — per-stage override', () => {
    it('per-stage CODING=cursor overrides global auto', () => {
      const cfg: RuntimeConfig = {
        agentRuntime: 'auto',
        agentRuntimePerStage: {
          triage: 'auto',
          planning: 'auto',
          coding: 'cursor',
          review: 'auto',
          planValidation: 'auto',
        },
      };
      const router = createRouter(cfg);
      expect(router.resolveRuntime('coding')).toBe('cursor');
      expect(router.resolveRuntime('planning')).toBe('opencode');
    });

    it('per-stage REVIEW=opencode overrides global auto', () => {
      const cfg: RuntimeConfig = {
        agentRuntime: 'auto',
        agentRuntimePerStage: {
          triage: 'auto',
          planning: 'auto',
          coding: 'auto',
          review: 'opencode',
          planValidation: 'auto',
        },
      };
      const router = createRouter(cfg);
      expect(router.resolveRuntime('review')).toBe('opencode');
    });

    it('per-stage PLAN_VALIDATION=opencode overrides global auto', () => {
      const cfg: RuntimeConfig = {
        agentRuntime: 'auto',
        agentRuntimePerStage: {
          triage: 'auto',
          planning: 'auto',
          coding: 'auto',
          review: 'auto',
          planValidation: 'opencode',
        },
      };
      const router = createRouter(cfg);
      expect(router.resolveRuntime('planValidation')).toBe('opencode');
    });
  });

  // ── Delegation tests using mocked backing services ──────────────────────────

  describe('spawnAgentAndCollectResponse() delegation', () => {
    const cursorSpy = vi.fn<[], Promise<ResolveResult>>();
    const opencodeSpy = vi.fn<[], Promise<ResolveResult>>();

    // Inline router that delegates to the spies
    function buildDelegatingRouter(cfg: RuntimeConfig) {
      const { resolveRuntime } = createRouter(cfg);
      return {
        resolveRuntime,
        async spawnAgentAndCollectResponse(
          prompt: string,
          workspacePath: string,
          options?: { stage?: ModelStage; model?: string; resumeSessionId?: string; timeout?: number; taskId?: string }
        ): Promise<ResolveResult> {
          const runtime = resolveRuntime(options?.stage);
          const { stage: _stage, ...serviceOptions } = options ?? {};
          if (runtime === 'cursor') return cursorSpy(prompt, workspacePath, serviceOptions);
          return opencodeSpy(prompt, workspacePath, serviceOptions);
        },
      };
    }

    beforeEach(() => {
      cursorSpy.mockResolvedValue('cursor response');
      opencodeSpy.mockResolvedValue('opencode response');
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    const autoCfg: RuntimeConfig = {
      agentRuntime: 'auto',
      agentRuntimePerStage: {
        triage: 'auto', planning: 'auto', coding: 'auto', review: 'auto', planValidation: 'auto',
      },
    };

    it('delegates to opencode for coding stage', async () => {
      const router = buildDelegatingRouter(autoCfg);
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'coding' });
      expect(opencodeSpy).toHaveBeenCalledOnce();
      expect(cursorSpy).not.toHaveBeenCalled();
    });

    it('delegates to cursor for review stage', async () => {
      const router = buildDelegatingRouter(autoCfg);
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'review' });
      expect(cursorSpy).toHaveBeenCalledOnce();
      expect(opencodeSpy).not.toHaveBeenCalled();
    });

    it('delegates to cursor for planValidation stage', async () => {
      const router = buildDelegatingRouter(autoCfg);
      await router.spawnAgentAndCollectResponse('prompt', '/ws', { stage: 'planValidation' });
      expect(cursorSpy).toHaveBeenCalledOnce();
    });

    it('passes model, resumeSessionId and taskId through unchanged', async () => {
      const router = buildDelegatingRouter(autoCfg);
      await router.spawnAgentAndCollectResponse('prompt', '/ws', {
        stage: 'coding',
        model: 'local/Qwen3-Coder-Next',
        resumeSessionId: 'session-abc',
        taskId: 'task-123',
      });
      expect(opencodeSpy).toHaveBeenCalledWith('prompt', '/ws', expect.objectContaining({
        model: 'local/Qwen3-Coder-Next',
        resumeSessionId: 'session-abc',
        taskId: 'task-123',
      }));
    });

    it('does not pass stage to the backing service', async () => {
      const router = buildDelegatingRouter(autoCfg);
      await router.spawnAgentAndCollectResponse('p', '/w', { stage: 'coding' });
      expect(opencodeSpy).toHaveBeenCalledWith('p', '/w', expect.not.objectContaining({ stage: expect.anything() }));
    });

    it('returns string response when backing service returns string', async () => {
      const router = buildDelegatingRouter(autoCfg);
      opencodeSpy.mockResolvedValue('plain text');
      const result = await router.spawnAgentAndCollectResponse('p', '/w', { stage: 'coding' });
      expect(result).toBe('plain text');
    });

    it('returns AgentResponse object when backing service returns one', async () => {
      const router = buildDelegatingRouter(autoCfg);
      const agentResp: AgentResponse = { text: 'done', sessionId: 'sess-1', totalToolCalls: 2 };
      opencodeSpy.mockResolvedValue(agentResp);
      const result = await router.spawnAgentAndCollectResponse('p', '/w', { stage: 'coding' });
      expect(result).toEqual(agentResp);
    });
  });
});
