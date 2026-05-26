/**
 * Agent Process Service Interface
 * Contract for spawning and managing agent CLI processes.
 */

import type { ChildProcess } from 'child_process';

export interface AgentSpawnOptions {
  onSessionId?: (sessionId: string) => Promise<void>;
  onError?: (error: Error) => Promise<void>;
}

export interface AgentCollectOptions {
  resumeSessionId?: string;
  timeout?: number;
}

export interface IAgentProcessService {
  /** Verify agent command exists */
  verifyAgent(): Promise<void>;

  /** Spawn an agent process */
  spawnAgent(
    prompt: string,
    workspacePath: string,
    options?: AgentSpawnOptions
  ): Promise<{ sessionId: string | null; process: ChildProcess }>;

  /** Spawn agent and collect full response text */
  spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: AgentCollectOptions
  ): Promise<string>;
}
