/**
 * Port: Run agent with prompt and collect response.
 * Implemented by CursorAgentService and OpencodeAgentService.
 */

export interface AgentResponse {
  text: string;
  mcpToolCalls?: string[];
  prReviewToolCalled?: boolean;
  totalToolCalls?: number;
  sessionId?: string;
}

export interface SpawnAgentOptions {
  resumeSessionId?: string;
  timeout?: number;
  mode?: 'plan' | 'ask';
  model?: string;
  taskId?: string;
  returnToolCallInfo?: boolean;
  customEnv?: Record<string, string>;
  projectWorkspacePath?: string;
}

export interface SpawnAgentResult {
  sessionId: string | null;
  process: import('child_process').ChildProcess;
}

export interface IAgentRuntime {
  /** Run agent and collect full response (streaming collected to string or AgentResponse). */
  spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: SpawnAgentOptions
  ): Promise<string | AgentResponse>;

  /** Verify the agent binary is available. */
  verifyAgent(): Promise<void>;
}
