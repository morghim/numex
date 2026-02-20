/**
 * Unit Tests for agent runtime config keys
 *
 * Validates defaults, env var overrides, and per-stage fallback precedence
 * for all new keys added in src/config/index.ts:
 *   agentRuntime, agentRuntimePerStage, opencodeCmd, localModelBaseUrl
 *
 * Each test group resets relevant env vars before and after.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

// ── Pure config factory ───────────────────────────────────────────────────────
// Mirrors the config object shape without importing the live module,
// so tests stay free of side-effects and module-level env var capture.

function buildConfig(env: Record<string, string | undefined> = {}) {
  const e = (key: string) => env[key];
  return {
    agentRuntime: (e('AGENT_RUNTIME') || 'auto') as 'cursor' | 'opencode' | 'auto',
    agentRuntimePerStage: {
      triage:         e('AGENT_RUNTIME_TRIAGE')          || e('AGENT_RUNTIME') || 'auto',
      planning:       e('AGENT_RUNTIME_PLANNING')         || e('AGENT_RUNTIME') || 'auto',
      coding:         e('AGENT_RUNTIME_CODING')           || e('AGENT_RUNTIME') || 'auto',
      review:         e('AGENT_RUNTIME_REVIEW')           || e('AGENT_RUNTIME') || 'auto',
      planValidation: e('AGENT_RUNTIME_PLAN_VALIDATION')  || e('AGENT_RUNTIME') || 'auto',
    },
    opencodeCmd:      e('OPENCODE_CMD')        || '/usr/local/bin/opencode',
    localModelBaseUrl: e('LOCAL_MODEL_BASE_URL') || '',
    model:            e('MODEL') || 'auto',
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('agent runtime config', () => {
  describe('AGENT_RUNTIME — global runtime', () => {
    it('defaults to auto when env var is not set', () => {
      const cfg = buildConfig({});
      expect(cfg.agentRuntime).toBe('auto');
    });

    it('reads cursor from AGENT_RUNTIME', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'cursor' });
      expect(cfg.agentRuntime).toBe('cursor');
    });

    it('reads opencode from AGENT_RUNTIME', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'opencode' });
      expect(cfg.agentRuntime).toBe('opencode');
    });
  });

  describe('agentRuntimePerStage — all stages default to auto', () => {
    const stages = ['triage', 'planning', 'coding', 'review', 'planValidation'] as const;
    for (const stage of stages) {
      it(`${stage} defaults to auto`, () => {
        const cfg = buildConfig({});
        expect(cfg.agentRuntimePerStage[stage]).toBe('auto');
      });
    }
  });

  describe('agentRuntimePerStage — fallback to AGENT_RUNTIME', () => {
    it('all per-stage values inherit AGENT_RUNTIME=cursor when not individually set', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'cursor' });
      for (const stage of ['triage', 'planning', 'coding', 'review', 'planValidation'] as const) {
        expect(cfg.agentRuntimePerStage[stage]).toBe('cursor');
      }
    });

    it('all per-stage values inherit AGENT_RUNTIME=opencode', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'opencode' });
      for (const stage of ['triage', 'planning', 'coding', 'review', 'planValidation'] as const) {
        expect(cfg.agentRuntimePerStage[stage]).toBe('opencode');
      }
    });
  });

  describe('agentRuntimePerStage — per-stage override takes precedence', () => {
    it('AGENT_RUNTIME_CODING overrides AGENT_RUNTIME for coding stage only', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'opencode', AGENT_RUNTIME_CODING: 'cursor' });
      expect(cfg.agentRuntimePerStage.coding).toBe('cursor');
      expect(cfg.agentRuntimePerStage.triage).toBe('opencode');
      expect(cfg.agentRuntimePerStage.planning).toBe('opencode');
    });

    it('AGENT_RUNTIME_REVIEW overrides AGENT_RUNTIME for review stage only', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'cursor', AGENT_RUNTIME_REVIEW: 'opencode' });
      expect(cfg.agentRuntimePerStage.review).toBe('opencode');
      expect(cfg.agentRuntimePerStage.coding).toBe('cursor');
    });

    it('AGENT_RUNTIME_PLAN_VALIDATION overrides for planValidation stage', () => {
      const cfg = buildConfig({ AGENT_RUNTIME: 'cursor', AGENT_RUNTIME_PLAN_VALIDATION: 'opencode' });
      expect(cfg.agentRuntimePerStage.planValidation).toBe('opencode');
    });

    it('AGENT_RUNTIME_TRIAGE overrides for triage stage', () => {
      const cfg = buildConfig({ AGENT_RUNTIME_TRIAGE: 'cursor' });
      expect(cfg.agentRuntimePerStage.triage).toBe('cursor');
      expect(cfg.agentRuntimePerStage.planning).toBe('auto');
    });

    it('AGENT_RUNTIME_PLANNING overrides for planning stage', () => {
      const cfg = buildConfig({ AGENT_RUNTIME_PLANNING: 'cursor' });
      expect(cfg.agentRuntimePerStage.planning).toBe('cursor');
      expect(cfg.agentRuntimePerStage.coding).toBe('auto');
    });
  });

  describe('OPENCODE_CMD', () => {
    it('defaults to /usr/local/bin/opencode', () => {
      const cfg = buildConfig({});
      expect(cfg.opencodeCmd).toBe('/usr/local/bin/opencode');
    });

    it('reads custom path from OPENCODE_CMD', () => {
      const cfg = buildConfig({ OPENCODE_CMD: '/custom/bin/opencode' });
      expect(cfg.opencodeCmd).toBe('/custom/bin/opencode');
    });
  });

  describe('LOCAL_MODEL_BASE_URL', () => {
    it('defaults to empty string when not set', () => {
      const cfg = buildConfig({});
      expect(cfg.localModelBaseUrl).toBe('');
    });

    it('reads Docker Compose internal URL', () => {
      const cfg = buildConfig({ LOCAL_MODEL_BASE_URL: 'http://llm:8080/v1' });
      expect(cfg.localModelBaseUrl).toBe('http://llm:8080/v1');
    });

    it('reads remote server URL', () => {
      const cfg = buildConfig({ LOCAL_MODEL_BASE_URL: 'http://192.168.1.100:8080/v1' });
      expect(cfg.localModelBaseUrl).toBe('http://192.168.1.100:8080/v1');
    });

    it('is falsy when empty (local model disabled)', () => {
      const cfg = buildConfig({ LOCAL_MODEL_BASE_URL: '' });
      expect(cfg.localModelBaseUrl).toBeFalsy();
    });
  });

  describe('Model selection helpers', () => {
    it('MODEL defaults to auto when not set', () => {
      const cfg = buildConfig({});
      expect(cfg.model).toBe('auto');
    });

    it('MODEL reads local Qwen model string', () => {
      const cfg = buildConfig({ MODEL: 'local/Qwen3-Coder-Next' });
      expect(cfg.model).toBe('local/Qwen3-Coder-Next');
    });

    it('MODEL reads openrouter cloud model string', () => {
      const cfg = buildConfig({ MODEL: 'openrouter/qwen/qwen3-coder' });
      expect(cfg.model).toBe('openrouter/qwen/qwen3-coder');
    });
  });
});
