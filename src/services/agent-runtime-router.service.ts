/**
 * Agent Runtime Router
 * Selects between CursorAgentService and OpencodeAgentService based on:
 *   1. Per-stage env var override (AGENT_RUNTIME_CODING, etc.)
 *   2. Global AGENT_RUNTIME env var
 *   3. Built-in auto defaults:
 *        triage, planning, coding  → opencode  (local Qwen3-Coder-Next or OpenRouter)
 *        review, planValidation    → cursor    (GitHub MCP tool-calling)
 */

import { config } from '../config/index.js';
import { cursorAgentService } from './cursor-agent.service.js';
import { opencodeAgentService } from './opencode-agent.service.js';
import { logger } from '../utils/logger.js';
import type { AgentResponse } from './cursor-agent.service.js';
import type { SubagentConfig } from './subagent.service.js';
import type { ModelStage } from './model-routing.service.js';

export type AgentRuntime = 'cursor' | 'opencode';

export class AgentRuntimeRouter {
  /**
   * Resolve which runtime to use for a given workflow stage.
   * Priority: per-stage env var > global AGENT_RUNTIME > auto defaults
   */
  resolveRuntime(stage?: ModelStage): AgentRuntime {
    const perStage = stage
      ? config.agentRuntimePerStage[stage] ?? config.agentRuntime
      : config.agentRuntime;

    if (perStage === 'cursor') return 'cursor';
    if (perStage === 'opencode') return 'opencode';

    // 'auto' built-in defaults
    if (stage === 'review' || stage === 'planValidation') return 'cursor';
    return 'opencode';
  }

  /**
   * Spawn the appropriate agent CLI and collect the response.
   * Drop-in replacement for cursorAgentService.spawnAgentAndCollectResponse().
   */
  async spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: {
      stage?: ModelStage;
      resumeSessionId?: string;
      timeout?: number;
      mode?: 'plan' | 'ask';
      model?: string;
      taskId?: string;
      returnToolCallInfo?: boolean;
      customEnv?: Record<string, string>;
      /** Subagent configurations — forwarded to both Cursor and opencode services */
      subagentConfigs?: SubagentConfig[];
      /** Project workspace path for todo DB; when set, todos are loaded from this path instead of workspacePath. */
      projectWorkspacePath?: string;
    }
  ): Promise<string | AgentResponse> {
    const runtime = this.resolveRuntime(options?.stage);
    logger.info(`AgentRuntimeRouter: stage=${options?.stage ?? 'n/a'} → runtime=${runtime}`);

    const { stage: _stage, ...serviceOptions } = options ?? {};

    if (runtime === 'cursor') {
      return cursorAgentService.spawnAgentAndCollectResponse(
        prompt,
        workspacePath,
        serviceOptions
      );
    }

    return opencodeAgentService.spawnAgentAndCollectResponse(
      prompt,
      workspacePath,
      serviceOptions
    );
  }
}

export const agentRuntimeRouter = new AgentRuntimeRouter();
